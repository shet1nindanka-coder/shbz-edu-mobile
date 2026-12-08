// Словарь раздела ученика: /student/** и компоненты student-*, дедлайны, ДЗ.
// Обе языковые версии рядом — так проще держать их синхронными; английская
// типизирована русской, лишний или пропущенный ключ не соберётся.
export const studentRu = {
  // Короткие названия дней недели, Пн…Вс — для графика недели и календаря.
  weekdaysShort: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  deadlines: {
    kicker: "Расписание",
    title: "Занятия и дедлайны"
  },
  homeworks: {
    kicker: "Домашние задания",
    title: "Мои ДЗ",
    migrationNotice: "Раздел ДЗ появится после обновления базы данных до актуальной версии.",
    emptyTitle: "ДЗ пока не выдано",
    emptyHint: "Когда учитель выдаст ДЗ, оно появится здесь."
  },
  homework: {
    backToAll: "← Ко всем ДЗ",
    deadlineUntil: "Дедлайн до {date}",
    solvedOf: "Выполнено {solved} из {total}",
    numbers: "Номера",
    downloadTasks: "Скачать задания"
  },
  info: {
    kicker: "Общая инфа",
    title: "Баллы и разбалловка"
  },
  lesson: {
    kicker: "Классная работа",
    title: "Урок",
    noLessonTitle: "Сейчас урока нет",
    upcoming:
      "Ближайшее занятие «{title}» — {date}. Классная работа появится здесь за {minutes} мин до начала.",
    noUpcoming: "Когда учитель назначит занятие и оно начнётся, здесь появится классная работа.",
    // Ученик попросился на уже идущее открытое занятие, учитель ещё не ответил.
    joinPendingTitle: "Ждём ответа учителя",
    joinPending: "Вы попросились на занятие «{title}». Как только учитель пустит, классная работа откроется здесь.",
    autoRefresh: "Перезагружать страницу не нужно — урок откроется сам."
  },
  number: {
    backToHomeworks: "← К моим ДЗ",
    title: "Номер {number}"
  },
  theory: {
    kicker: "Теория",
    title: "Теория по темам",
    emptyTitle: "Файлов теории пока нет.",
    emptyHint: "Как только учитель прикрепит теорию к темам, она появится здесь."
  },
  deadlineList: {
    doneBadge: "Выполнено",
    overdueBadge: "Просрочено",
    emptyDefault: "На эту дату дедлайнов нет.",
    progressDone: "ДЗ выполнено полностью",
    progressNotStarted: "ДЗ ещё не начато",
    progress: "Прогресс ДЗ: {percent}%",
    meta: "ДЗ до {date} · Выполнено {solved} из {total}",
    open: "Открыть ДЗ"
  },
  upcoming: {
    title: "Ближайшие ДЗ",
    whatsNext: "Что дальше",
    empty: "Пока нет назначенных ДЗ."
  },
  statusBadge: {
    unmarked: "Не отмечено"
  },
  examInfo: {
    ege: "ЕГЭ",
    oge: "ОГЭ",
    tablistAria: "Экзамен",
    scaleTitle: "Первичные → тестовые",
    tasksTitle: "Сколько даёт каждое задание",
    gradesTitle: "Оценка по первичным",
    grade: "Оценка {grade}",
    points: "баллов",
    egeTasks: [
      "№ 1–12 — по 1 первичному баллу",
      "№ 13, 15, 16 — по 2 первичных балла",
      "№ 14 и 17 — по 3 первичных балла",
      "№ 18 и 19 — по 4 первичных балла"
    ],
    ogeTasks: [
      "№ 1–19 (часть 1) — по 1 первичному баллу",
      "№ 20–25 (часть 2, развёрнутый ответ) — по 2 первичных балла"
    ],
    ogeGrade3Note: "из них не меньше 2 баллов за геометрию (№ 15–19, 23–25)"
  },
  submissions: {
    deadlineUntil: "ДЗ до {date} · ",
    solvedOf: "Выполнено {solved} из {total}",
    photos: " · Фото: {count}",
    open: "Открыть ДЗ",
    numberAria: "№ {number} — {status}",
    numberUnmarked: "номер ещё не отмечен",
    allDone: "Все ДЗ выполнены — новых пока нет.",
    archived: "Выполненные ДЗ ({count})"
  },
  numberCard: {
    title: "Номер {number}",
    noteSaveFailed: "Заметка не сохранилась.",
    statusHint: "Статус выставляется автоматической проверкой решения или учителем.",
    condition: "Условие",
    note: "Заметка",
    saving: "Сохраняем…",
    saved: "Сохранено",
    notePlaceholder: "Заметка для себя: что не понял, что спросить у учителя…",
    noteAria: "Заметка к номеру {number}"
  },
  notifications: {
    justNow: "только что",
    minutesAgo: "{n} мин назад",
    today: "сегодня, {time}",
    dateTime: "{date}, {time}",
    aria: "Уведомления",
    ariaUnread: "Уведомления: {count} непрочитанных",
    title: "Уведомления",
    markAllRead: "Прочитать все",
    empty: "Уведомлений нет"
  },
  check: {
    verdicts: {
      CORRECT: "Верно",
      INCORRECT: "Перерешай",
      UNCERTAIN: "Не распознано — проверит учитель"
    },
    startFailed: "Не удалось запустить проверку.",
    title: "Автоматическая проверка",
    subtitle: "Сверит фото с эталонными ответами",
    needPhotos: "Сначала прикрепите фото решения",
    running: "Проверяется…",
    starting: "Запускаем…",
    start: "Проверить решение",
    statusRunning: "Проверка решения выполняется.",
    statusDone: "Проверка завершена. Верно: {correct}, перерешать: {incorrect}, на проверке учителя: {uncertain}.",
    statusDoneEmpty:
      "На этих фото не нашлось ни одного номера из задания. Фото ушли в историю проверок — прикрепите следующую партию.",
    statusFailed: "Проверка не удалась.",
    runningHint: "Решение проверяется — обычно это занимает до минуты. Страница обновится сама.",
    pollBroken: "Не получается узнать статус проверки — соединение с сервером прерывается. Обновите страницу через минуту.",
    checkedAt: "Проверено: {date}",
    correctCount: "Верно {n}",
    incorrectCount: "Перерешать {n}",
    uncertainCount: "На проверке учителя {n}",
    answer: "Ответ: {answer}",
    redo: "Перерешать № {number}",
    redoHint: "Затем замените фото с решением и запустите проверку ещё раз."
  },
  checkErrors: {
    fallback:
      "Проверка не удалась — что-то сломалось на нашей стороне. Попробуйте ещё раз, а если не получится — напишите преподавателю.",
    interrupted: "Проверка прервалась. Отправьте решение на проверку ещё раз.",
    disabled: "Автоматическая проверка сейчас выключена. Покажите решение преподавателю.",
    timeout: "Проверка шла слишком долго и была остановлена. Подождите пару минут и запустите её ещё раз.",
    quota: "Лимит автоматических проверок пока исчерпан. Попробуйте позже или напишите преподавателю — он проверит вручную.",
    unavailable: "Сервис проверки сейчас недоступен или перегружен. Попробуйте ещё раз через несколько минут.",
    queue: "Сейчас слишком много проверок одновременно. Подождите пару минут и запустите проверку снова.",
    image: "Не получилось разобрать фото решения. Переснимите страницы при хорошем свете, без бликов, и загрузите заново."
  },
  uncertainComment: "Не удалось уверенно разобрать решение по фото. Покажи его учителю — он проверит вручную.",
  // Подготовка файлов решения перед загрузкой (урок и ДЗ): lib/solution-photo-prepare.ts.
  solutionFiles: {
    preparing: "Готовим фото…",
    fileRejected: "Не подходит: {names}. Прикрепите фото (JPG, PNG, HEIC, WEBP) или PDF.",
    fileUnreadable: "Не удалось открыть: {names}. Сохраните файл как JPG и прикрепите снова.",
    pdfPagesSkipped: "Места хватило не на все страницы PDF: взяты первые, ещё {count} не вошли.",
    pageForms: ["{n} страница", "{n} страницы", "{n} страниц"]
  },
  photos: {
    // Все фото решений ДЗ: прикреплённые сейчас и уже проверенные партии (карточка учителя и страница ученика).
    gallery: {
      title: "Фото решений · {n}",
      pending: "Ждут проверки",
      // {date} — когда партию отправили на проверку.
      checked: "Проверены · отправлены {date}",
      failed: "Проверка не удалась · отправлены {date}",
      running: "Проверяются · отправлены {date}",
      showAll: "Показать все фото ({n})",
      showLess: "Свернуть",
      earlierTitle: "Уже отправлены на проверку · {n}",
      earlierHint: "Эти фото сохранены — учитель видит их в вашем ДЗ."
    },
    title: "Фото решений",
    subtitle: "Учитель увидит их при проверке",
    uploadFailed: "Не удалось загрузить фото.",
    deleteFailed: "Не удалось удалить фото.",
    uploading: "Загружаем…",
    limitReached: "Лимит партии — {max} фото. Отправьте их на проверку, после неё можно прикрепить следующие",
    dropHint: "Перетащите фото или PDF сюда или нажмите",
    dragTitle: "Отпустите файлы",
    successTitle: "Файлы добавлены",
    upTo: "До {max} фото на одну проверку · JPG, PNG, HEIC, WEBP или PDF (по странице на фото). После проверки фото уходят в историю, и можно прикрепить следующие",
    inputAria: "Загрузить фото решения",
    deleteAria: "Удалить фото",
    deleteTitle: "Удалить фото?",
    deleteDescription: "Фото решения будет удалено. Это действие нельзя отменить."
  },
  lessonView: {
    results: {
      SOLVED: "Принято",
      PARTIAL: "С ошибками",
      NOT_SOLVED: "Перерешай",
      SKIPPED: "Не успел"
    },
    verdicts: {
      CORRECT: "Верно",
      INCORRECT: "Перерешай",
      UNCERTAIN: "Проверит учитель"
    },
    // Урок открыт за 5 минут до начала и ещё 20 минут после конца по расписанию.
    opensEarly: "Урок начнётся в {time}. Начинать можно уже сейчас.",
    overtime: "Время урока вышло. Доделать и сдать решения можно до {time}.",
    submitFailed: "Не удалось сдать решение.",
    tooManyPhotos: "К одному номеру можно приложить не больше {n} фото. Выберите меньше.",
    photosTooLarge: "Фото слишком большие: вместе {size} МБ, а можно не больше {max} МБ. Отправьте меньше фото за раз.",
    networkError: "Нет связи с сервером. Проверьте интернет и отправьте решение ещё раз.",
    checking: "Проверяется…",
    submittedAt: "сдано в {time}",
    uploading: "Загружаем…",
    resubmit: "Пересдать № {number}",
    submit: "Сдать № {number}",
    takePhoto: "Сфотографировать",
    takePhotoAria: "Сфотографировать решение № {number}",
    pickFromGallery: "Выбрать файл",
    pickFromGalleryAria: "Выбрать фото или PDF решения № {number}",
    camera: {
      title: "Решение № {number}",
      starting: "Включаем камеру…",
      hint: "Положите лист ровно, чтобы решение целиком попало в кадр",
      shutter: "Сделать снимок",
      done: "Готово",
      close: "Закрыть камеру",
      shots: "{n} из {max} фото",
      retry: "Попробовать снова",
      systemCamera: "Открыть камеру телефона",
      errors: {
        denied:
          "Браузер не дал доступ к камере. Разрешите камеру для сайта в настройках браузера или снимите камерой телефона.",
        notFound: "Камера не найдена. Снимите камерой телефона или выберите фото из галереи.",
        busy: "Камера занята другим приложением. Закройте его и попробуйте снова.",
        unsupported: "Этот браузер не умеет снимать на сайте. Снимите камерой телефона или выберите фото из галереи.",
        unknown: "Не удалось включить камеру. Попробуйте снова или снимите камерой телефона.",
        captureFailed: "Снимок не получился. Попробуйте ещё раз."
      }
    },
    stagedPhotoAlt: "Фото решения {n}",
    removePhotoAria: "Убрать фото {n}",
    stagedCount: "{n} из {max} фото — проверьте и сдайте",
    upTo: "До {max} фото · снимок, фото или PDF · JPG, PNG, HEIC, WEBP",
    summary:
      "Закрыто {closed} из {total} в основной части. Сдавайте решение фото — проверка подскажет результат, спорные номера посмотрит учитель.",
    pollBroken: "Не получается узнать статус проверки — соединение с сервером прерывается. Обновите страницу через минуту.",
    mainPart: "Основная часть",
    noItems: "Учитель ещё не собрал набор — задания появятся здесь сами, обновлять страницу не нужно.",
    extraPart: "Дополнительная часть",
    extraLocked: "Откроется, когда будет закрыта основная часть",
    extraLockedHint: "Ещё {count} — и дополнительные задачи станут доступны.",
    problemForms: ["{n} номер", "{n} номера", "{n} номеров"]
  },
  weekly: {
    title: "Огонёк и ритм",
    flame: "Огонёк",
    daysShort: "{n} дн.",
    dayForms: ["{n} день", "{n} дня", "{n} дней"],
    solvedForms: ["{n} номер", "{n} номера", "{n} номеров"],
    noSolvedToday: "Без закрытых номеров",
    daysToGo: "Ещё {days}",
    maxColor: "Максимальный цвет",
    goalHint: "до нового цвета огонька ({days})",
    streakHeadline: "{days} подряд",
    igniteFirst: "Зажгите первый день",
    todayDone: "Сегодня сделано",
    nextGoal: "Следующая цель",
    week: "За неделю",
    weekSummary: "{solved} закрыто за последние 7 дней.",
    dayActiveAria: "{day}: закрыто номеров — {count}",
    dayEmptyAria: "{day}: нет закрытых номеров"
  },
  fileCard: {
    openInBrowser: "Открыть в браузере",
    // Та же кнопка в узкой карточке, где длинная подпись не помещается.
    openShort: "Открыть файл",
    download: "Скачать файл",
    notUploaded: "Файл пока не загружен.",
    previewHidden: "Предпросмотр скрыт. Файл можно открыть или скачать.",
    docxHint: "Для DOCX встроенный предпросмотр зависит от браузера."
  },
  pdf: {
    error: "Не удалось показать предпросмотр. Откройте файл кнопкой выше.",
    loading: "Загружаем предпросмотр…",
    aria: "Предпросмотр: {name}"
  },
  fullscreen: {
    open: "Открыть",
    dialogAria: "Предпросмотр файла {name}",
    download: "Скачать файл",
    closeAria: "Закрыть предпросмотр",
    close: "Закрыть",
    iframeTitle: "Предпросмотр: {name}"
  }
};

export const studentEn: typeof studentRu = {
  weekdaysShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  deadlines: {
    kicker: "Schedule",
    title: "Lessons and deadlines"
  },
  homeworks: {
    kicker: "Homework",
    title: "My homework",
    migrationNotice: "The homework section will appear once the database is updated to the latest version.",
    emptyTitle: "No homework yet",
    emptyHint: "Homework your teacher assigns will show up here."
  },
  homework: {
    backToAll: "← All homework",
    deadlineUntil: "Due {date}",
    solvedOf: "{solved} of {total} done",
    numbers: "Problems",
    downloadTasks: "Download problems"
  },
  info: {
    kicker: "General info",
    title: "Scores and grading"
  },
  lesson: {
    kicker: "Classwork",
    title: "Lesson",
    noLessonTitle: "No lesson right now",
    upcoming: "Next lesson: “{title}” — {date}. Classwork will appear here {minutes} min before it starts.",
    noUpcoming: "Once your teacher schedules a lesson and it starts, classwork will appear here.",
    joinPendingTitle: "Waiting for the teacher",
    joinPending: "You asked to join “{title}”. As soon as the teacher lets you in, classwork will open here.",
    autoRefresh: "No need to reload — the lesson will open on its own."
  },
  number: {
    backToHomeworks: "← My homework",
    title: "Problem {number}"
  },
  theory: {
    kicker: "Theory",
    title: "Theory by topic",
    emptyTitle: "No theory files yet.",
    emptyHint: "As soon as your teacher attaches theory to a topic, it will appear here."
  },
  deadlineList: {
    doneBadge: "Done",
    overdueBadge: "Overdue",
    emptyDefault: "No deadlines on this date.",
    progressDone: "Homework fully done",
    progressNotStarted: "Homework not started",
    progress: "Progress: {percent}%",
    meta: "Due {date} · {solved} of {total} done",
    open: "Open homework"
  },
  upcoming: {
    title: "Upcoming homework",
    whatsNext: "What's next",
    empty: "No homework assigned yet."
  },
  statusBadge: {
    unmarked: "Not marked"
  },
  examInfo: {
    ege: "EGE",
    oge: "OGE",
    tablistAria: "Exam",
    scaleTitle: "Raw → scaled score",
    tasksTitle: "Points per task",
    gradesTitle: "Grade by raw score",
    grade: "Grade {grade}",
    points: "points",
    egeTasks: [
      "Tasks 1–12 — 1 raw point each",
      "Tasks 13, 15, 16 — 2 raw points each",
      "Tasks 14 and 17 — 3 raw points each",
      "Tasks 18 and 19 — 4 raw points each"
    ],
    ogeTasks: [
      "Tasks 1–19 (part 1) — 1 raw point each",
      "Tasks 20–25 (part 2, full solution) — 2 raw points each"
    ],
    ogeGrade3Note: "with at least 2 points from geometry (tasks 15–19, 23–25)"
  },
  submissions: {
    deadlineUntil: "Due {date} · ",
    solvedOf: "{solved} of {total} done",
    photos: " · Photos: {count}",
    open: "Open homework",
    numberAria: "No. {number} — {status}",
    numberUnmarked: "not marked yet",
    allDone: "All homework is done — nothing new yet.",
    archived: "Completed homework ({count})"
  },
  numberCard: {
    title: "Problem {number}",
    noteSaveFailed: "Could not save the note.",
    statusHint: "The status is set by the AI check or by your teacher.",
    condition: "Problem statement",
    note: "Note",
    saving: "Saving…",
    saved: "Saved",
    notePlaceholder: "A note to yourself: what's unclear, what to ask the teacher…",
    noteAria: "Note for problem {number}"
  },
  notifications: {
    justNow: "just now",
    minutesAgo: "{n} min ago",
    today: "today, {time}",
    dateTime: "{date}, {time}",
    aria: "Notifications",
    ariaUnread: "Notifications: {count} unread",
    title: "Notifications",
    markAllRead: "Mark all as read",
    empty: "No notifications"
  },
  check: {
    verdicts: {
      CORRECT: "Correct",
      INCORRECT: "Redo",
      UNCERTAIN: "Not recognised — teacher will check"
    },
    startFailed: "Could not start the check.",
    title: "AI check",
    subtitle: "Compares your photos with the answer key",
    needPhotos: "Attach solution photos first",
    running: "Checking…",
    starting: "Starting…",
    start: "Check solution",
    statusRunning: "Solution check in progress.",
    statusDone: "Check finished. Correct: {correct}, redo: {incorrect}, under teacher review: {uncertain}.",
    statusDoneEmpty:
      "None of the assigned problems were found in these photos. They went to the check history — attach the next batch.",
    statusFailed: "Check failed.",
    runningHint: "Checking your solution — this usually takes up to a minute. The page refreshes on its own.",
    pollBroken: "Can't get the check status — the connection to the server keeps dropping. Reload the page in a minute.",
    checkedAt: "Checked: {date}",
    correctCount: "Correct {n}",
    incorrectCount: "Redo {n}",
    uncertainCount: "Under teacher review {n}",
    answer: "Answer: {answer}",
    redo: "Redo No. {number}",
    redoHint: "Then replace the solution photo and run the check again."
  },
  checkErrors: {
    fallback: "The check failed — something broke on our side. Try again, and if it still fails, message your teacher.",
    interrupted: "The check was interrupted. Send your solution for checking again.",
    disabled: "Automatic checking is turned off right now. Show your solution to your teacher.",
    timeout: "The check took too long and was stopped. Wait a couple of minutes and run it again.",
    quota: "The AI check limit has been reached for now. Try later or message your teacher — they'll check it by hand.",
    unavailable: "The check service is unavailable or overloaded right now. Try again in a few minutes.",
    queue: "Too many checks are running at once. Wait a couple of minutes and start the check again.",
    image: "Could not read the solution photos. Retake the pages in good light, without glare, and upload them again."
  },
  uncertainComment: "Could not confidently read the solution from the photo. Show it to your teacher — they'll check it by hand.",
  solutionFiles: {
    preparing: "Preparing photos…",
    fileRejected: "Not supported: {names}. Attach a photo (JPG, PNG, HEIC, WEBP) or a PDF.",
    fileUnreadable: "Could not open: {names}. Save the file as JPG and attach it again.",
    pdfPagesSkipped: "Not all PDF pages fit: the first ones were taken, {count} more didn’t fit.",
    pageForms: ["{n} page", "{n} pages"]
  },
  photos: {
    gallery: {
      title: "Solution photos · {n}",
      pending: "Waiting for a check",
      checked: "Checked · sent {date}",
      failed: "Check failed · sent {date}",
      running: "Being checked · sent {date}",
      showAll: "Show all photos ({n})",
      showLess: "Collapse",
      earlierTitle: "Already sent for a check · {n}",
      earlierHint: "These photos are saved — your teacher sees them in your homework."
    },
    title: "Solution photos",
    subtitle: "Your teacher will see them when reviewing",
    uploadFailed: "Could not upload the photos.",
    deleteFailed: "Could not delete the photo.",
    uploading: "Uploading…",
    limitReached: "Batch limit — {max} photos. Send them for a check; after it you can attach the next ones",
    dropHint: "Drop photos or a PDF here or click",
    dragTitle: "Release to upload",
    successTitle: "Files added",
    upTo: "Up to {max} photos per check · JPG, PNG, HEIC, WEBP or PDF (one page per photo). After the check the photos move to history and you can attach the next ones",
    inputAria: "Upload solution photos",
    deleteAria: "Delete photo",
    deleteTitle: "Delete photo?",
    deleteDescription: "The solution photo will be deleted. This can't be undone."
  },
  lessonView: {
    results: {
      SOLVED: "Accepted",
      PARTIAL: "With mistakes",
      NOT_SOLVED: "Redo",
      SKIPPED: "Not reached"
    },
    verdicts: {
      CORRECT: "Correct",
      INCORRECT: "Redo",
      UNCERTAIN: "Teacher will check"
    },
    opensEarly: "The lesson starts at {time}. You can begin right now.",
    overtime: "Lesson time is up. You can finish and submit solutions until {time}.",
    submitFailed: "Could not submit the solution.",
    tooManyPhotos: "You can attach at most {n} photos to one problem. Pick fewer.",
    photosTooLarge: "The photos are too large: {size} MB in total, the limit is {max} MB. Send fewer photos at once.",
    networkError: "No connection to the server. Check your internet and submit the solution again.",
    checking: "Checking…",
    submittedAt: "submitted at {time}",
    uploading: "Uploading…",
    resubmit: "Resubmit No. {number}",
    submit: "Submit No. {number}",
    takePhoto: "Take a photo",
    takePhotoAria: "Take a photo of the solution for No. {number}",
    pickFromGallery: "Choose a file",
    pickFromGalleryAria: "Choose a photo or PDF of the solution for No. {number}",
    camera: {
      title: "Solution No. {number}",
      starting: "Turning the camera on…",
      hint: "Lay the sheet flat so the whole solution fits in the frame",
      shutter: "Take the shot",
      done: "Done",
      close: "Close the camera",
      shots: "{n} of {max} photos",
      retry: "Try again",
      systemCamera: "Open the phone camera",
      errors: {
        denied:
          "The browser blocked the camera. Allow the camera for this site in the browser settings or use the phone camera.",
        notFound: "No camera found. Use the phone camera or pick a photo from the gallery.",
        busy: "Another app is using the camera. Close it and try again.",
        unsupported: "This browser can’t take photos on the site. Use the phone camera or pick a photo from the gallery.",
        unknown: "Could not turn the camera on. Try again or use the phone camera.",
        captureFailed: "The shot didn’t work. Try again."
      }
    },
    stagedPhotoAlt: "Solution photo {n}",
    removePhotoAria: "Remove photo {n}",
    stagedCount: "{n} of {max} photos — check and submit",
    upTo: "Up to {max} photos · camera, photo or PDF · JPG, PNG, HEIC, WEBP",
    summary:
      "{closed} of {total} closed in the main part. Submit solutions as photos — the check shows the result, and your teacher reviews anything unclear.",
    pollBroken: "Can't get the check status — the connection to the server keeps dropping. Reload the page in a minute.",
    mainPart: "Main part",
    noItems: "Your teacher hasn’t put the set together yet — the problems will appear here on their own, no need to reload.",
    extraPart: "Extra part",
    extraLocked: "Unlocks once the main part is closed",
    extraLockedHint: "{count} more — and the extra problems unlock.",
    problemForms: ["{n} problem", "{n} problems"]
  },
  weekly: {
    title: "Streak and rhythm",
    flame: "Streak",
    daysShort: "{n} d",
    dayForms: ["{n} day", "{n} days"],
    solvedForms: ["{n} problem", "{n} problems"],
    noSolvedToday: "No problems closed",
    daysToGo: "{days} to go",
    maxColor: "Top colour reached",
    goalHint: "until the next flame colour ({days})",
    streakHeadline: "{days} in a row",
    igniteFirst: "Light up your first day",
    todayDone: "Done today",
    nextGoal: "Next goal",
    week: "This week",
    weekSummary: "{solved} closed in the last 7 days.",
    dayActiveAria: "{day}: problems closed — {count}",
    dayEmptyAria: "{day}: no problems closed"
  },
  fileCard: {
    openInBrowser: "Open in browser",
    openShort: "Open file",
    download: "Download file",
    notUploaded: "No file uploaded yet.",
    previewHidden: "Preview hidden. You can open or download the file.",
    docxHint: "Built-in DOCX preview depends on your browser."
  },
  pdf: {
    error: "Could not show the preview. Open the file with the button above.",
    loading: "Loading preview…",
    aria: "Preview: {name}"
  },
  fullscreen: {
    open: "Open",
    dialogAria: "File preview: {name}",
    download: "Download file",
    closeAria: "Close preview",
    close: "Close",
    iframeTitle: "Preview: {name}"
  }
};
