import { apiCommonRu } from "@/lib/i18n/dictionaries/api-common";
import { apiContentRu } from "@/lib/i18n/dictionaries/api-content";
import { apiPlannerRu } from "@/lib/i18n/dictionaries/api-planner";
import { apiStudentRu } from "@/lib/i18n/dictionaries/api-student";
import { plannerRu } from "@/lib/i18n/dictionaries/planner";
import { auditRu, notificationsRu } from "@/lib/i18n/dictionaries/records";
import { scheduleRu } from "@/lib/i18n/dictionaries/schedule";
import { studentRu } from "@/lib/i18n/dictionaries/student";
import { studentsRu } from "@/lib/i18n/dictionaries/students";
import { topicsRu } from "@/lib/i18n/dictionaries/topics";
import { whiteboardRu } from "@/lib/i18n/dictionaries/whiteboard";

// Русский словарь — эталон структуры: тип Dictionary выводится из него,
// поэтому в английском словаре нельзя ни пропустить ключ, ни добавить лишний.
// Строки с подстановкой используют {имя}, см. format() в lib/i18n.
// Общая оболочка (вход, навигация, настройки) лежит здесь; разделы кабинета —
// в своих файлах рядом (student / topics / students / planner).
export const ru = {
  apiCommon: apiCommonRu,
  apiStudent: apiStudentRu,
  apiContent: apiContentRu,
  apiPlanner: apiPlannerRu,
  audit: auditRu,
  notifications: notificationsRu,
  student: studentRu,
  topics: topicsRu,
  students: studentsRu,
  planner: plannerRu,
  schedule: scheduleRu,
  whiteboard: whiteboardRu,
  // Бренд: в ru «ШБЗ Школа», в en «ShBZ School» (решение владельца 09.12.2026) — логотип, заголовок вкладки.
  // Логотип — два слова без пробела: short («ШБЗ») чернилами, sub («Школа») фирменным цветом.
  brand: {
    name: "ШБЗ Школа",
    short: "ШБЗ",
    sub: "Школа"
  },
  meta: {
    description: "Платформа ШБЗ Школы: общие темы и материалы, индивидуальный прогресс и домашние задания учеников.",
    ogLocale: "ru_RU"
  },
  common: {
    save: "Сохранить",
    go: "Перейти",
    retry: "Попробовать снова",
    home: "На главную",
    noDate: "Без даты",
    homeworkN: "ДЗ {n}",
    // Подпись ДЗ без своего названия: номер ДЗ ученика по этой теме и тема (lib/auto-title.ts).
    homeworkNTopic: "ДЗ {n} · {topic}",
    // Знак номера: «№ 211» / «No. 211» (решение владельца 09.12.2026 — в en знака № нет).
    numberSign: "№ {n}",
    // Ссылка для клавиатуры — первый Tab на странице, видна только в фокусе (QA 09.12.2026).
    skipToContent: "Перейти к содержимому"
  },
  // Автоназвание занятия, если учитель не написал своё (lib/auto-title.ts): «Математика, суббота 18:00».
  // Собирается при показе на языке и в поясе зрителя (решение владельца 09.12.2026). Без времени — только предмет.
  lessonTitle: {
    autoTitle: "{subject}, {weekday} {time}",
    subjects: { MATH: "Математика", INFORMATICS: "Информатика" }
  },
  roles: {
    STUDENT: "Ученик",
    TEACHER: "Учитель",
    DEVELOPER: "Разработчик"
  },
  status: {
    // Статусы номера везде словами, а не цветом (решение владельца 09.12.2026).
    GREEN: { label: "решено", shortLabel: "Решено" },
    YELLOW: { label: "с ошибками", shortLabel: "С ошибками" },
    RED: { label: "не решено", shortLabel: "Не решено" }
  },
  fileSize: { bytes: "Б", kilobytes: "КБ", megabytes: "МБ" },
  passwordPolicy: {
    tooShort: "Пароль должен быть не короче 8 символов.",
    tooLong: "Пароль не должен быть длиннее {max} символов.",
    noLetter: "Пароль должен содержать хотя бы одну букву.",
    noDigit: "Пароль должен содержать хотя бы одну цифру.",
    common: "Этот пароль слишком распространён, выберите другой."
  },
  progress: {
    statuses: { GREEN: "Решено", YELLOW: "С ошибками", RED: "Не решено", none: "Без отметки" },
    sources: {
      teacher: "Отметка учителя",
      homework_check: "Проверка ДЗ",
      lesson_teacher: "Итог занятия от учителя",
      lesson_check: "Проверка на занятии",
      lesson_end: "Завершение занятия"
    },
    decisions: {
      changed: "Статус изменён",
      reaffirmed: "Отметка подтверждена повторно",
      unchanged: "Статус уже совпадает",
      uncertain: "Проверка не дала определённого результата",
      downgrade_blocked: "Проверка ДЗ не понижает достигнутый статус",
      newer_status: "Сохранена отметка, сделанная после запуска проверки",
      no_status: "Этот итог не меняет общий прогресс",
      lesson_result_preserved: "Сохранён ранее выставленный итог занятия"
    }
  },
  nav: {
    sections: "Разделы",
    menu: "Меню",
    settings: "Настройки",
    logout: "Выйти",
    student: {
      overview: "обзор",
      lesson: "занятие",
      homeworks: "дз",
      deadlines: "расписание",
      theory: "теория",
      info: "общая инфа",
      settings: "настройки"
    },
    teacher: {
      overview: "обзор",
      topics: "темы",
      students: "ученики",
      lessons: "занятия",
      schedule: "расписание",
      settings: "настройки"
    },
    developer: {
      topics: "темы",
      accounts: "аккаунты",
      lessons: "занятия",
      schedule: "расписание",
      panel: "дев-панель",
      settings: "настройки"
    }
  },
  login: {
    title: "Вход",
    subtitle: "Войдите в личный кабинет платформы",
    loginLabel: "Логин",
    // Вход общий для учеников и учителей — без примера вида teacher@example.com.
    loginPlaceholder: "Логин или почта",
    passwordLabel: "Пароль",
    passwordPlaceholder: "Введите пароль",
    showPassword: "Показать",
    hidePassword: "Скрыть",
    showPasswordAria: "Показать пароль",
    hidePasswordAria: "Скрыть пароль",
    submit: "Войти",
    submitting: "Входим…",
    help: "Не получается войти? Напишите преподавателю:",
    rateLimitedFor: "Слишком много попыток входа. Попробуйте снова через {minutes}.",
    minuteForms: ["{n} минуту", "{n} минуты", "{n} минут"],
    errors: {
      empty: "Введите логин и пароль.",
      invalid: "Неверный логин или пароль.",
      database:
        "Не удалось войти — что-то сломалось на нашей стороне. Попробуйте через минуту, а если не пройдёт — напишите преподавателю.",
      rateLimited: "Слишком много попыток входа. Подождите несколько минут и попробуйте снова."
    }
  },
  numberSearch: {
    placeholder: "Найти номер",
    searching: "Ищем номер…",
    invalid: "Введите корректный номер.",
    // Ученику — какой номер искать (QA 09.12.2026): новичок без ДЗ не знает ни одного номера.
    studentInvalid: "Номер — только цифры, например 283005.",
    studentFormat: "Номер из ДЗ — только цифры, например 283005.",
    notFound: "Не удалось найти тему по этому номеру.",
    aria: "Найти номер и открыть его страницу",
    submit: "Найти",
    open: "Найти номер",
    openTitle: "Найти номер («/»)",
    hint: "Введите номер и нажмите Enter — откроется страница номера.",
    // Только на устройствах с клавиатурой и мышью: на телефоне клавиши «/» нет.
    hintKey: "С любой страницы — клавиша «/»."
  },
  shells: {
    errorTitle: "Раздел временно недоступен",
    errorDescription:
      "Во время загрузки кабинета что-то пошло не так. Попробуйте повторить запрос или вернуться на главную страницу.",
    loginErrorTitle: "Не удалось открыть вход",
    loginErrorDescription:
      "Страница входа временно недоступна. Попробуйте повторить загрузку или вернуться на главную.",
    notFoundTitle: "Страница не найдена",
    notFoundDescription: "Возможно, эта страница была удалена или вы перешли по неверной ссылке."
  },
  settings: {
    kicker: "Профиль и интерфейс",
    title: "Настройки",
    notices: {
      infoUpdated: "Личная информация успешно обновлена.",
      infoInvalid: "Укажите имя для профиля.",
      infoSave: "Не удалось сохранить личную информацию. Повторите попытку.",
      passwordUpdated: "Пароль успешно обновлен.",
      passwordInvalid:
        "Новый пароль: минимум 8 символов, обязательно буквы и цифры, без слишком простых комбинаций.",
      passwordMismatch: "Новый пароль и подтверждение не совпадают.",
      passwordCurrent: "Текущий пароль указан неверно.",
      passwordRateLimited: "Слишком много попыток сменить пароль. Подождите 15 минут и попробуйте снова.",
      passwordSave: "Не удалось обновить пароль. Повторите попытку."
    },
    personalInfo: "Личная информация",
    name: "Имя",
    namePlaceholder: "Ваше имя",
    loginLabel: "Логин для входа",
    loginCopyLabel: "Логин",
    nameHint: "Имя в шапке обновится сразу.",
    changePassword: "Сменить пароль",
    currentPassword: "Текущий пароль",
    currentPasswordPlaceholder: "Введите текущий пароль",
    newPassword: "Новый пароль",
    newPasswordPlaceholder: "От 8 символов, буквы и цифры",
    repeatPassword: "Повторите новый пароль",
    repeatPasswordPlaceholder: "Повторите новый пароль",
    updatePassword: "Обновить пароль",
    passwordHint: "Сессии на других устройствах завершатся, текущая будет безопасно обновлена.",
    profileStatus: "Статус профиля",
    role: "Роль",
    onPlatform: "На платформе"
  },
  interface: {
    title: "Интерфейс",
    theme: {
      label: "Тема",
      hint: "Светлое, тёмное или системное оформление интерфейса.",
      system: "Системная",
      // Уже 360 px «Системная» не влезает в строку сегмента — там короткая подпись.
      systemShort: "Авто",
      light: "Светлая",
      dark: "Тёмная"
    },
    hints: {
      label: "Подсказки",
      // Переключатель прячет все `ui-hint` сайта, а не только пояснения в настройках (QA 09.12.2026, цикл 7).
      hint: "Короткие пояснения под формами и кнопками на всех страницах.",
      on: "Включены",
      off: "Скрыты"
    },
    // В каком поясе показано время на сайте; пояс берётся с устройства (QA 09.12.2026).
    timeZone: "Часовой пояс: {zone} — по часам устройства",
    language: {
      label: "Язык",
      hint: "Язык интерфейса кабинета. Применяется сразу на всех страницах.",
      ru: "Русский",
      en: "English"
    }
  },
  studentHome: {
    kicker: "Обзор",
    title: "Твой кабинет",
    // «С чего начать» вместо пустого огонька: у ученика нет ни ДЗ, ни отметок (решение владельца 09.12.2026).
    starter: {
      title: "С чего начать",
      homework: "ДЗ выдаст учитель — оно появится здесь и в «Моих ДЗ».",
      openLessonsForms: [
        "А пока можно записаться на открытое занятие: в расписании {n} занятие.",
        "А пока можно записаться на открытое занятие: в расписании {n} занятия.",
        "А пока можно записаться на открытое занятие: в расписании {n} занятий."
      ],
      noOpenLessons: "Открытые занятия появляются в расписании — на них можно записаться самому.",
      schedule: "Открыть расписание",
      theory: "Теория по темам — в разделе «Теория»."
    },
    // Блок «Мой прогресс»: темы со светофором, по клику — номера темы.
    progress: {
      title: "Мой прогресс",
      hint: "Темы, где у тебя есть отмеченные номера. Нажми на тему, чтобы увидеть номера.",
      empty: "Пока нет отмеченных номеров. Когда решишь номера в ДЗ или на занятии, здесь появятся темы с цветами.",
      solved: "{green} из {total} решено",
      // Номер без отметки — «не отмечено», как в карточке ДЗ и на странице номера (QA ночь 10.12.2026).
      statuses: { GREEN: "решено", YELLOW: "с ошибками", RED: "не решено", none: "не отмечено" },
      numberAria: "Номер {number}: {status}",
      barAria: "Решено {green}, с ошибками {yellow}, не решено {red}, не отмечено {none}"
    }
  },
  teacherHome: {
    kicker: "Обзор",
    title: "Кабинет преподавателя",
    next: {
      kicker: "Следующее занятие",
      kickerLive: "Сейчас идёт",
      today: "сегодня",
      tomorrow: "завтра",
      inMinutes: "через {m} мин",
      inHours: "через {h} ч",
      inHoursMinutes: "через {h} ч {m} мин",
      live: "идёт {elapsed} мин из {total}",
      atTime: "{day} в {time}",
      then: "Дальше: {who} · {when}",
      solo: "индивидуальное",
      group: "групповое",
      minutes: "{n} мин",
      studentForms: ["{n} ученик", "{n} ученика", "{n} учеников"],
      itemsForms: ["{n} номер в плане", "{n} номера в плане", "{n} номеров в плане"],
      itemsEachForms: ["по {n} номеру", "по {n} номера", "по {n} номеров"],
      selecting: "подбор: готово {ready} из {total}",
      selectingSolo: "ИИ подбирает номера",
      selectionFailed: "подбор не удался\u00a0— соберите вручную",
      overdueChip: "ДЗ просрочено",
      overdueSolo: "«{topic}»: решено {count}, срок прошёл {date}.",
      overdueCount: "{solved} из {total}",
      overdueHint: "Можно начать занятие с разбора.",
      overdueGroupForms: ["у {n} ученика: {names}", "у {n} учеников: {names}", "у {n} учеников: {names}"],
      andMore: "{names} и ещё {n}",
      openBoard: "Открыть доску занятия",
      backToLesson: "Вернуться к занятию",
      handout: "Раздатка PDF",
      emptyTitle: "Ближайших занятий нет",
      emptyText: "Составьте занятие\u00a0— одному ученику или открытое, с записью. Ближайшее появится здесь.",
      compose: "Составить занятие"
    },
    attention: {
      title: "Требует внимания",
      filterAria: "Фильтр очереди",
      filterAll: "Всё",
      filterUrgent: "Срочное",
      shownForms: ["Показана {n} строка", "Показаны {n} строки", "Показано {n} строк"],
      shownPartForms: ["Показана {n} строка из {total}", "Показаны {n} строки из {total}", "Показано {n} строк из {total}"],
      showMore: "Показать ещё {n}",
      overdueChip: "ДЗ просрочено",
      overdueChipDays: "ДЗ просрочено · {days}",
      dayForms: ["{n} дн.", "{n} дн.", "{n} дн."],
      reviewChipForms: ["на проверку · {n} номер", "на проверку · {n} номера", "на проверку · {n} номеров"],
      redChipForms: ["{n} красный", "{n} красных", "{n} красных"],
      callsDueChip: "пора позвонить · {n}",
      callsOverdueChip: "просрочено · {n}",
      callsDueFact: "пора позвонить: {n}",
      overdueOne: "«{topic}»: {count}",
      overdueCount: "решено {solved} из {total}",
      overdueManyForms: ["{n} ДЗ просрочено", "{n} ДЗ просрочены", "{n} ДЗ просрочено"],
      reviewForms: ["{n} номер на\u00a0проверку", "{n} номера на\u00a0проверку", "{n} номеров на\u00a0проверку"],
      reviewLessonForms: ["{n} номер с занятия на\u00a0проверку", "{n} номера с занятия на\u00a0проверку", "{n} номеров с занятия на\u00a0проверку"],
      redForms: ["{n} красный номер", "{n} красных номера", "{n} красных номеров"],
      inProgressForms: ["{n} ДЗ в работе", "{n} ДЗ в работе", "{n} ДЗ в работе"],
      noOverdueCalls: "просроченных нет",
      andMore: "{names} и ещё {n}",
      waiting: "Остальное может подождать: {names}.",
      waitingCalls: "звонки родителям",
      emptyTitle: "Всё проверено",
      emptyText: "Просроченных ДЗ, номеров на проверку и красных номеров нет, звонки родителям\u00a0— по плану."
    },
    reference: {
      materials: "Материалы",
      topicForms: ["тема", "темы", "тем"],
      numberForms: ["номер", "номера", "номеров"],
      fileForms: ["файл", "файла", "файлов"],
      calls: "Звонки родителям",
      callsDue: "пора позвонить",
      callsOverdue: "просрочено"
    },
    pulse: {
      title: "Ученики",
      lessonToday: "занятие сегодня в {time}",
      meta: "{n} за 7 дней · {last}",
      metaSr: "решено {n} за 7 дней, последняя активность — {last}",
      today: "сегодня",
      yesterday: "вчера",
      daysAgoForms: ["{n} день назад", "{n} дня назад", "{n} дней назад"],
      longAgo: "больше месяца назад",
      noActivity: "пока без отметок",
      redForms: ["{n} красный номер", "{n} красных номера", "{n} красных номеров"],
      streakForms: ["Огонёк: {n} день", "Огонёк: {n} дня", "Огонёк: {n} дней"],
      all: "Ученики и прогресс",
      // {n} — сколько учеников на главной: избранные и ученики занятий на неделе (блок показывает первых).
      allCount: "Все на главной ({n})",
      empty: "Здесь будут ваши избранные ученики и ученики ваших занятий на ближайшую неделю. Созданные вами ученики попадают в избранное сами, любого другого отметьте звёздочкой",
      addStudent: "Найти или добавить ученика"
    }
  }
};
