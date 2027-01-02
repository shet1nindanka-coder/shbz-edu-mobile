// Общие JSON-ошибки API-роутов: одинаковые тексты из разных роутов живут
// здесь, чтобы не множить копии. Специфичные ошибки — в api-student /
// api-content / api-planner. Английская версия типизирована русской.
export const apiCommonRu = {
  sessionExpired: "Сессия истекла. Войдите заново.",
  unauthorized: "Нет доступа.",
  developerRightsRequired: "Нужны права разработчика.",
  invalidData: "Некорректные данные.",
  // Учитель или разработчик вошёл, но не принял правила — lib/legal/api-guard.ts.
  legalRequired: "Правила платформы не приняты. Обновите страницу и примите их, чтобы продолжить.",
  rateLimited: "Слишком много запросов. Подождите немного и попробуйте снова.",
  // Страница вместо файла, открытого ссылкой (lib/document-refusal.ts); под заголовком — текст отказа.
  documentRefusal: { title: "Файл не скачался", retry: "Попробовать ещё раз", back: "Назад" },
  serviceUnavailable: "Сервис временно недоступен. Попробуйте снова позже.",
  reportsBusy: "Сервер занят формированием отчётов. Попробуйте через минуту.",
  // PDF ДЗ и раздатки: очередь сборки переполнена. Видят и ученик, и учитель — без обращения.
  pdfBusy: "Сервер занят: сейчас собирается слишком много PDF. Скачать файл можно через минуту.",
  // {what} — что именно не создано: «Таблица ДЗ», «Колонка deadlineAt».
  migrationMissing: "{what} ещё не создана в PostgreSQL. Сначала примените миграцию.",
  studentNotFound: "Ученик не найден.",
  topicNotFound: "Тема не найдена.",
  numberNotFound: "Номер не найден.",
  homeworkNotFound: "ДЗ не найдено.",
  lessonNotFound: "Занятие не найдено.",
  draftNotFound: "Черновик не найден.",
  studentOrNumberNotFound: "Ученик или номер задания не найден.",
  // Неизвестный адрес под /api/* (app/api/[...path]/route.ts).
  apiNotFound: "Такого адреса API нет.",
  // Доска занятия (app/api/lesson-boards/**).
  whiteboard: {
    notOpenYet: "Доска откроется за 30 минут до начала занятия.",
    closed: "Доска закрыта: она хранится час после занятия.",
    unscheduled: "У занятия нет времени — доска появится, когда его назначат.",
    locked: "Учитель выключил рисование для учеников.",
    forbidden: "Это может только ведущий занятия.",
    tooMany: "На доске слишком много всего. Очистите лист или удалите лишние картинки.",
    badImage: "Нужна картинка PNG или JPEG до 4 МБ.",
    // MAX_DECODED_PIXELS — тот же потолок, что у фото решений.
    tooManyPixels: "У картинки слишком большое разрешение — можно до 60 мегапикселей.",
    badPage: "Такого листа на доске нет.",
    // WHITEBOARD_MAX_PAGES; ученикам — раньше (WHITEBOARD_MAX_PAGES_PER_STUDENT и WHITEBOARD_LEADER_PAGE_RESERVE).
    pagesLimit: "Больше листов на доску не добавить.",
    studentPagesLimit: "Листы для учеников закончились. Ещё лист может добавить учитель.",
    foreignSheet: "Это лист другого ученика: писать можно на своём и на общем."
  },
  // Видеозвонок занятия (app/api/lesson-calls/**).
  lessonCall: {
    disabled: "Для этого занятия видеозвонки не включены.",
    leaderOnly: "Это может только ведущий занятия.",
    notOpenYet: "Звонок ещё не открыт: ученики входят за 5 минут до начала, ведущий — за 30.",
    closed: "Звонок закрыт: занятие закончилось.",
    unscheduled: "У занятия нет времени — звонок появится, когда его назначат.",
    full: "В звонке уже 12 человек — свободных мест нет.",
    removed: "Ведущий удалил этот аккаунт из звонка. Вернуть может только он.",
    elsewhere: "Этот аккаунт уже в звонке на другом устройстве.",
    notInCall: "Этого ученика уже нет в звонке.",
    serverDown: "Видеосервер не отвечает. Попробуйте через минуту."
  }
};

export const apiCommonEn: typeof apiCommonRu = {
  sessionExpired: "Your session has expired. Please sign in again.",
  unauthorized: "Access denied.",
  developerRightsRequired: "Developer rights are required.",
  invalidData: "Invalid data.",
  legalRequired: "The platform terms have not been accepted. Reload the page and accept them to continue.",
  rateLimited: "Too many requests. Wait a moment and try again.",
  documentRefusal: { title: "The file wasn't downloaded", retry: "Try again", back: "Back" },
  serviceUnavailable: "The service is temporarily unavailable. Try again later.",
  reportsBusy: "The server is busy generating reports. Try again in a minute.",
  pdfBusy: "The server is busy: too many PDFs are being prepared right now. The file can be downloaded in a minute.",
  migrationMissing: "{what} hasn't been created in PostgreSQL yet. Apply the migration first.",
  studentNotFound: "Student not found.",
  topicNotFound: "Topic not found.",
  numberNotFound: "Problem not found.",
  homeworkNotFound: "Homework not found.",
  lessonNotFound: "Lesson not found.",
  draftNotFound: "Draft not found.",
  studentOrNumberNotFound: "Student or problem not found.",
  apiNotFound: "No such API endpoint.",
  whiteboard: {
    notOpenYet: "The whiteboard opens 30 minutes before the lesson starts.",
    closed: "The whiteboard is closed: it is kept for an hour after the lesson.",
    unscheduled: "The lesson has no time yet — the whiteboard appears once it is scheduled.",
    locked: "The teacher has turned off drawing for students.",
    forbidden: "Only the lesson's teacher can do this.",
    tooMany: "There is too much on the whiteboard. Clear the sheet or delete some images.",
    badImage: "A PNG or JPEG image up to 4 MB is required.",
    tooManyPixels: "The image resolution is too high — up to 60 megapixels is allowed.",
    badPage: "There is no such sheet on the whiteboard.",
    pagesLimit: "No more sheets can be added to the whiteboard.",
    studentPagesLimit: "There are no more sheets for students. The teacher can add another one.",
    foreignSheet: "This is another student's sheet: you can write on your own and on the shared one."
  },
  lessonCall: {
    disabled: "Video calls aren't turned on for this lesson.",
    leaderOnly: "Only the lesson's teacher can do this.",
    notOpenYet: "The call isn't open yet: students can join 5 minutes before the start, the teacher 30.",
    closed: "The call is closed: the lesson is over.",
    unscheduled: "The lesson has no time yet — the call appears once it is scheduled.",
    full: "There are already 12 people in the call — no seats left.",
    removed: "The teacher removed this account from the call. Only they can let it back in.",
    elsewhere: "This account is already in the call on another device.",
    notInCall: "This student is no longer in the call.",
    serverDown: "The video server isn't responding. Try again in a minute."
  }
};
