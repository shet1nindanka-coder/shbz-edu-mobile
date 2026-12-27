// Словарь раздела ученика: /student/** и компоненты student-*, дедлайны, ДЗ.
// Обе языковые версии рядом — так проще держать их синхронными; английская
// типизирована русской, лишний или пропущенный ключ не соберётся.
export const studentRu = {
  // Короткие названия дней недели, Пн…Вс — для графика недели и календаря.
  weekdaysShort: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  deadlines: {
    title: "Расписание"
  },
  homeworks: {
    title: "Мои ДЗ",
    migrationNotice: "Раздел ДЗ появится после обновления базы данных до актуальной версии.",
    // По старой ссылке на отменённое ДЗ (QA 10.12.2026).
    gone: "Этого ДЗ больше нет: учитель его отменил.",
    // Та же фраза, что в «Ближайшем дедлайне» расписания (решение владельца №20, 09.12.2026).
    emptyTitle: "ДЗ пока не выдавали",
    emptyHint: "Когда учитель выдаст ДЗ, оно появится здесь."
  },
  homework: {
    backToAll: "← Ко всем ДЗ",
    // «до 14 декабря 2026 г., 23:59»: «Дедлайн до …» — тавтология (QA 09.12.2026).
    deadlineUntil: "до {date}",
    solvedOf: "Выполнено {solved} из {total}",
    withMistakes: " · с ошибками: {n}",
    numbers: "Номера",
    downloadTasks: "Скачать задания",
    // Просроченное ДЗ: сдачу всё равно принимаем, учитель видит, что прислано после срока.
    overdueStillOpen: "Срок прошёл, но ДЗ ещё можно сдать — учитель увидит, что оно сдано позже.",
    // Ссылка на теорию темы ДЗ (QA 09.12.2026); у ДЗ из нескольких тем — по ссылке на тему.
    theory: "Теория по теме",
    theoryForTopic: "Теория: {topic}",
    // Строка над фото решений (решение владельца 09.12.2026): на телефоне номера ниже первого экрана.
    numberCountForms: ["{n} номер", "{n} номера", "{n} номеров"],
    // Подсказка о статусе — один раз над номерами, а не в каждой карточке (решение владельца 09.12.2026).
    statusHint: "Отметки ставит автопроверка по фото, учитель может их поправить.",
    // Нейросеть выключена — у всех или у этого ученика.
    statusHintTeacher: "Отметки ставит учитель."
  },
  info: {
    ege: "ЕГЭ",
    oge: "ОГЭ",
    // Только профильный уровень (решение владельца 09.12.2026). Расшифровка экзаменов — лишь в en.
    egeMeta: "Профильный уровень",
    // На русском расшифровка не нужна: строки под заголовком нет.
    ogeMeta: ""
  },
  lesson: {
    title: "Занятие",
    noLessonTitle: "Сейчас занятия нет",
    // {date} — «сб, 12 декабря, 11:00» (QA 09.12.2026).
    nextLesson: "Следующее занятие — {date}",
    // Сегодня и завтра — словами, как в карточке «Следующее занятие» и в расписании (QA ночь 10.12.2026).
    nextLessonToday: "Следующее занятие — сегодня, {time}",
    nextLessonTomorrow: "Следующее занятие — завтра, {time}",
    opensBefore: "Классная работа появится здесь за {minutes} мин до начала.",
    noUpcoming: "Когда учитель назначит занятие или ты запишешься на открытое, здесь появится классная работа.",
    openSchedule: "Расписание",
    // Строка под названием идущего занятия: «Идёт до 11:18 · ведёт Анна Петрова».
    liveUntil: "Идёт до {time}",
    timeRange: "{start}–{end}",
    leadOne: "ведёт {name}",
    leadMany: "ведут {names}",
    // Ученик попросился на уже идущее открытое занятие, учитель ещё не ответил.
    joinPendingTitle: "Ждём ответа учителя",
    joinPending: "Просьба пустить на занятие «{title}» отправлена. Как только учитель пустит, классная работа откроется здесь.",
    autoRefresh: "Перезагружать страницу не нужно — занятие откроется само."
  },
  number: {
    // По истории браузера; без истории — на обзор (решение владельца 09.12.2026).
    back: "← Назад",
    title: "Номер {number}"
  },
  theory: {
    title: "Теория",
    emptyTitle: "Файлов теории пока нет.",
    emptyHint: "Как только учитель прикрепит теорию к темам, она появится здесь."
  },
  deadlineList: {
    overdueBadge: "Просрочено",
    // Фото прикреплены до срока, учитель их ещё не отметил (awaitsTeacherCheck). То же слово в PDF-отчёте.
    handedInBadge: "Сдано, ждёт проверки",
    withMistakes: "с ошибками: {n}",
    metaDue: "до {date}",
    metaSolved: "Выполнено {solved} из {total}",
    open: "Открыть ДЗ"
  },
  upcoming: {
    title: "Ближайшие ДЗ",
    empty: "Пока нет назначенных ДЗ.",
    // Под списком, когда на главную поместились не все: сколько просрочено всего и ссылка на «Мои ДЗ».
    overdueCount: "Просрочено: {n}",
    all: "Все ДЗ"
  },
  statusBadge: {
    unmarked: "Не отмечено"
  },
  // Сколько осталось до срока ДЗ: «· осталось 2 дня» рядом со сроком (решение владельца 09.12.2026).
  daysLeft: {
    today: "срок сегодня",
    forms: ["остался {n} день", "осталось {n} дня", "осталось {n} дней"]
  },
  examInfo: {
    // Названия таблиц — первой строкой внутри плашек.
    scaleTitle: "Первичный балл → тестовый",
    // Подпись к клетке, выделенной рамкой.
    threshold: "Рамкой выделен порог: {primary} первичных — {secondary} тестовых. Меньше — экзамен не сдан.",
    tasksTitle: "Первичные баллы за каждое задание",
    gradesTitle: "Оценка по первичным баллам",
    grade: "Оценка {grade}",
    pointsForms: ["балл", "балла", "баллов"],
    egeTasks: [
      "№ 1–12",
      "№ 13, 15, 16",
      "№ 14 и 17",
      "№ 18 и 19"
    ],
    ogeTasks: [
      "№ 1–19 (часть 1)",
      "№ 20–25 (часть 2, развёрнутый ответ)"
    ],
    ogeGrade3Note: "из них не меньше 2 баллов за геометрию (№ 15–19, 23–25)"
  },
  submissions: {
    deadlineUntil: "до {date}",
    solvedOf: "Выполнено {solved} из {total}",
    withMistakes: " · с ошибками: {n}",
    photos: " · Фото: {count}",
    open: "Открыть ДЗ",
    numberAria: "№ {number} — {status}",
    numberUnmarked: "номер ещё не отмечен",
    allDone: "Все ДЗ выполнены — новых пока нет.",
    archived: "Выполненные ДЗ ({count})"
  },
  numberCard: {
    noteSaveFailed: "Заметка не сохранилась.",
    // Заметка сохраняется сама — и после обрыва связи тоже.
    noteOffline: "Нет связи с сервером. Заметка сохранится сама, когда связь вернётся, — не закрывай страницу.",
    // Под заголовком номера, видна всегда (решение владельца 09.12.2026).
    statusHint: "Отметки ставит автопроверка по фото, учитель может их поправить.",
    statusHintTeacher: "Отметки ставит учитель.",
    // Рядом с жёлтой отметкой: проверка пишет «Верно», а номер — «с ошибками», если раньше он был не решён.
    mistakesHint: "«С ошибками» — решено, но не с первого раза или с недочётами.",
    // У номера нет условия на сайте: ссылка на PDF заданий темы, без файла фразы нет (решение
    // владельца 09.12.2026). {link} — ссылка с текстом conditionPdfLink.
    conditionInPdf: "Условие — в {link}",
    conditionPdfLink: "PDF заданий темы",
    saving: "Сохраняем…",
    saved: "Сохранено",
    notePlaceholder: "Заметка — её увидит учитель: что не понял, что спросить…",
    // Под полем, когда в нём уже есть текст и подсказки внутри не видно.
    noteOwner: "Заметка, её видит учитель",
    noteAria: "Заметка к номеру {number}"
  },
  notifications: {
    justNow: "только что",
    minutesAgo: "{n} мин назад",
    today: "сегодня, {time}",
    dateTime: "{date}, {time}",
    aria: "Уведомления",
    ariaUnreadForms: ["Уведомления: {n} непрочитанное", "Уведомления: {n} непрочитанных", "Уведомления: {n} непрочитанных"],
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
    // Вместо кнопки проверки: нейросеть выключена — у всех или у этого ученика.
    byTeacher: "Решение проверит учитель",
    byTeacherHint: "Прикрепи фото, он получит уведомление.",
    byTeacherSent: "Фото отправлены, учитель их видит. Когда проверит, придёт уведомление.",
    byTeacherDone: "Учитель проверил решение",
    byTeacherDoneHint: "Отметки — у номеров ниже. Исправишь ошибки — прикрепи новые фото.",
    // Почему нет быстрой проверки: ученик выключил её сам (рядом кнопка turnOn), так решил родитель или нет 14 лет.
    whyOwn: "Нейросеть находит ошибки за минуту. Передумаешь — включи её.",
    whyParent: "Проверка нейросетью выключена: так решил родитель.",
    whyUnderAge: "Проверка нейросетью — с 14 лет. Исполнится — скажи учителю.",
    turnOn: "Включить проверку нейросетью",
    previousCheck: "Прошлая проверка нейросетью",
    subtitle: "Сверит фото с эталонными ответами",
    needPhotos: "Сначала прикрепи фото решения",
    needNewPhotos: "Чтобы проверить ещё раз, прикрепи новые фото",
    running: "Проверяется…",
    starting: "Запускаем…",
    start: "Проверить решение",
    statusRunning: "Проверка решения выполняется.",
    statusDone: "Проверка завершена. Верно: {correct}, перерешать: {incorrect}, на проверке учителя: {uncertain}.",
    statusDoneEmpty:
      "На этих фото не нашлось ни одного номера из задания. Фото ушли в историю проверок — прикрепи следующую партию.",
    statusFailed: "Проверка не удалась.",
    runningHint: "Решение проверяется — обычно это занимает до минуты. Страница обновится сама.",
    pollBroken: "Не получается узнать статус проверки — соединение с сервером прерывается. Обнови страницу через минуту.",
    checkedAt: "Проверено: {date}",
    correctCount: "Верно {n}",
    incorrectCount: "Перерешать {n}",
    uncertainCount: "На проверке учителя {n}",
    answer: "Ответ: {answer}",
    redo: "Перерешать № {number}",
    redoHint: "Потом прикрепи новое фото решения и запусти проверку ещё раз."
  },
  checkErrors: {
    fallback:
      "Проверка не удалась — что-то сломалось на нашей стороне. Попробуй ещё раз, а если не получится — напиши преподавателю.",
    interrupted: "Проверка прервалась. Отправь решение на проверку ещё раз.",
    disabled: "Автоматическая проверка сейчас выключена. Покажи решение преподавателю.",
    noConsent: "Проверка нейросетью для тебя выключена. Фото сохранены — решение проверит учитель.",
    timeout: "Проверка шла слишком долго и была остановлена. Подожди пару минут и запусти её ещё раз.",
    quota: "Лимит автоматических проверок пока исчерпан. Попробуй позже или напиши преподавателю — он проверит вручную.",
    unavailable: "Сервис проверки сейчас недоступен или перегружен. Попробуй ещё раз через несколько минут.",
    queue: "Сейчас слишком много проверок одновременно. Подожди пару минут и запусти проверку снова.",
    image: "Не получилось разобрать фото решения. Пересними страницы при хорошем свете, без бликов, и загрузи заново."
  },
  uncertainComment: "Не удалось уверенно разобрать решение по фото. Покажи его учителю — он проверит вручную.",
  // Комментарий ИИ назвал правильный ответ: вместо него — эта фраза, целиком его видит учитель.
  hiddenComment: "В решении есть ошибка. Проверь ход решения ещё раз или спроси учителя.",
  // Решение принято без нейросети: ученик её не разрешал, она выключена или кончился дневной лимит.
  notCheckedComment: "Решение отправлено без автопроверки, его посмотрит учитель.",
  // Подготовка файлов решения перед загрузкой (урок и ДЗ): lib/solution-photo-prepare.ts.
  solutionFiles: {
    preparing: "Готовим фото…",
    fileRejected: "Не подходит: {names}. Прикрепи фото (JPG, PNG, HEIC, WEBP) или PDF.",
    fileUnreadable: "Не удалось открыть: {names}. Сохрани файл как JPG и прикрепи снова.",
    pdfPagesSkipped: "Места хватило не на все страницы PDF: взяты первые, ещё {count} не вошли.",
    pageForms: ["{n} страница", "{n} страницы", "{n} страниц"],
    // Не ui-hint: лист уходит нейросети как есть, и родителю так и сказано (lib/i18n/dictionaries/consent.ts).
    noName: "Фотографируй только решение, без фамилии на листе."
  },
  photos: {
    // Все фото решений ДЗ: прикреплённые сейчас и уже проверенные партии (карточка учителя и страница ученика).
    gallery: {
      title: "Фото решений · {n}",
      pending: "Ждут проверки",
      // Учитель отметил номера сам, без автопроверки; {date} — когда.
      reviewed: "Проверены учителем · {date}",
      // {date} — когда партию отправили на проверку.
      checked: "Проверены · отправлены {date}",
      failed: "Проверка не удалась · отправлены {date}",
      running: "Проверяются · отправлены {date}",
      // Учителю: партия отправлена после срока ДЗ.
      late: "после срока",
      showAll: "Показать все фото ({n})",
      showLess: "Свернуть",
      earlierTitle: "Уже отправлены на проверку · {n}",
      earlierHint: "Эти фото сохранены — учитель видит их в твоём ДЗ."
    },
    title: "Фото решений",
    // Кнопки «сдать» у ДЗ нет, и новичок её ищет.
    subtitle: "Отдельно сдавать не нужно: учитель видит фото сразу.",
    uploadFailed: "Не удалось загрузить фото.",
    deleteFailed: "Не удалось удалить фото.",
    uploading: "Загружаем…",
    limitReached: "Лимит партии — {max} фото. Отправь их на проверку, после неё можно прикрепить следующие",
    // Проверяет учитель, а не нейросеть: фото остаются при ДЗ.
    limitReachedTeacher: "К ДЗ можно прикрепить {max} фото. Чтобы добавить ещё, убери лишние",
    // Компьютер с мышью: фото можно перетащить в рамку или выбрать нажатием на неё.
    // На сенсорном экране — touchHint, под ним кнопка камеры.
    dropHint: "Перетащи сюда фото или PDF или нажми, чтобы выбрать",
    touchHint: "Нажми, чтобы выбрать фото или PDF, или сфотографируй решение",
    dragTitle: "Отпусти файлы",
    successTitle: "Файлы добавлены",
    upTo: "До {max} фото на одну проверку · JPG, PNG, HEIC, WEBP или PDF (по странице на фото). После проверки фото уходят в историю, и можно прикрепить следующие.",
    upToTeacher: "До {max} фото · JPG, PNG, HEIC, WEBP или PDF (по странице на фото).",
    takePhotoAria: "Сфотографировать решение ДЗ",
    pickAria: "Выбрать фото или PDF решения ДЗ",
    cameraTitle: "Решение ДЗ",
    deleteAria: "Удалить фото",
    deleteTitle: "Удалить фото?",
    deleteDescription: "Фото решения будет удалено. Это действие нельзя отменить.",
    // Отправка не удалась: фото остаётся на странице, его можно отправить ещё раз или убрать.
    retryUpload: "Повторить",
    removeFailedAria: "Убрать неотправленное фото",
    notSentForms: ["{n} фото не отправлено", "{n} фото не отправлены", "{n} фото не отправлено"]
  },
  // Окно обрезки фото перед отправкой (урок и ДЗ): components/photo-crop-dialog.tsx.
  photoCrop: {
    title: "Обрезка фото",
    counter: "Фото {n} из {total}",
    hint: "Потяни за углы или края рамки, чтобы осталось только решение",
    loading: "Открываем фото…",
    frameAria: "Рамка обрезки. Стрелки двигают рамку, Shift со стрелками меняет её размер",
    rotate: "Повернуть",
    rotateAria: "Повернуть фото на 90° по часовой стрелке",
    reset: "Сбросить",
    resetAria: "Сбросить рамку и поворот",
    skip: "Без обрезки",
    skipAria: "Добавить фото без обрезки",
    cancelAria: "Не добавлять это фото",
    done: "Готово",
    applying: "Обрезаем…"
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
    opensEarly: "Занятие начнётся в {time}. Начинать можно уже сейчас.",
    overtime: "Время занятия вышло. Доделать и сдать решения можно до {time}.",
    submitFailed: "Не удалось сдать решение.",
    tooManyPhotos: "К одному номеру можно приложить не больше {n} фото. Выбери меньше.",
    photosTooLarge: "Фото слишком большие: вместе {size} МБ, а можно не больше {max} МБ. Отправь меньше фото за раз.",
    networkError: "Нет связи с сервером. Проверь интернет и отправь решение ещё раз.",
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
      hint: "Положи лист ровно, чтобы решение целиком попало в кадр",
      shutter: "Сделать снимок",
      done: "Готово",
      close: "Закрыть камеру",
      shots: "{n} из {max} фото",
      retry: "Попробовать снова",
      systemCamera: "Открыть камеру телефона",
      errors: {
        denied:
          "Браузер не дал доступ к камере. Разреши камеру для сайта в настройках браузера или сними камерой телефона.",
        notFound: "Камера не найдена. Сними камерой телефона или выбери фото из галереи.",
        busy: "Камера занята другим приложением. Закрой его и попробуй снова.",
        unsupported: "Этот браузер не умеет снимать на сайте. Сними камерой телефона или выбери фото из галереи.",
        unknown: "Не удалось включить камеру. Попробуй снова или сними камерой телефона.",
        captureFailed: "Снимок не получился. Попробуй ещё раз."
      }
    },
    stagedPhotoAlt: "Фото решения {n}",
    removePhotoAria: "Убрать фото {n}",
    stagedCount: "{n} из {max} фото — проверь и сдай",
    upTo: "До {max} фото · снимок, фото или PDF · JPG, PNG, HEIC, WEBP.",
    summary:
      "Закрыто {closed} из {total}. Сдавай решение фото — проверка подскажет результат, спорные номера посмотрит учитель.",
    // Нейросеть выключена — у всех или у этого ученика.
    summaryTeacher: "Закрыто {closed} из {total}. Сдавай решение фото — его посмотрит учитель.",
    // Основные номера закрыты все: призыв сдавать фото уже не к чему (QA 10.12.2026).
    summaryDone: "Все номера закрыты: {closed} из {total}.",
    // Дополнительные ещё есть.
    summaryDoneMain: "Основные номера закрыты: {closed} из {total}.",
    pollBroken: "Не получается узнать статус проверки — соединение с сервером прерывается. Обнови страницу через минуту.",
    mainPart: "Основная часть",
    noItems: "Учитель ещё не собрал набор — задания появятся здесь сами, обновлять страницу не нужно.",
    extraPart: "Дополнительная часть",
    // Плашка у номера: заголовка «Дополнительная часть» над карточками нет.
    extraChip: "дополнительный",
    extraLocked: "Дополнительные номера откроются, когда закроешь основные",
    extraLockedHint: "Осталось закрыть: {count}.",
    problemForms: ["{n} номер", "{n} номера", "{n} номеров"]
  },
  weekly: {
    title: "Огонёк и ритм",
    // Неразрывные пробелы: в узкой плитке число не отрывается от слова.
    dayForms: ["{n}\u00a0день", "{n}\u00a0дня", "{n}\u00a0дней"],
    // Плитки говорят одной фразой, без подписи над числом, — и называют, чего именно: «сделано 1» не понимали.
    solvedTodayForms: ["Сегодня сделан {n}\u00a0номер", "Сегодня сделано {n}\u00a0номера", "Сегодня сделано {n}\u00a0номеров"],
    noSolvedToday: "Сегодня пока ни одного номера",
    // Цель — следующий порог цвета огонька, со словом «подряд» (решение владельца 09.12.2026).
    goalDays: "Цель — {days} подряд",
    maxColor: "Максимальный цвет",
    goalHint: "Тогда огонёк сменит цвет",
    // Сегодня ещё ничего не закрыто: что сделать, чтобы огонёк не погас (или загорелся). Сам ученик
    // номер не отмечает — отметку дают сдачи (решение владельца 09.12.2026).
    keepAlive: "Сдай ДЗ на проверку или реши номер на занятии — огонёк не погаснет",
    igniteToday: "Сдай ДЗ на проверку или реши номер на занятии — огонёк загорится",
    // Решения проверяет не нейросеть: сама сдача огонёк не зажигает и не сохраняет.
    igniteTeacher: "Огонёк загорится, когда учитель отметит номер",
    keepAliveTeacher: "Огонёк не погаснет, если учитель сегодня отметит номер",
    streakHeadline: "{days} подряд",
    // Огонёк считает все отметки, и учителя тоже (решение владельца 09.12.2026) — так и подписываем.
    teacherMarksCount: "Засчитываются и отметки учителя",
    igniteFirst: "Зажги первый день",
    // Статусы словами (решение владельца 09.12.2026): «решено» — зелёные, «с ошибками» — жёлтые.
    weekSolved: "За 7 дней решено {solved}",
    weekSolvedWithMistakes: "За 7 дней решено {solved}, с ошибками {mistakes}",
    weekEmpty: "За 7 дней ни одного номера",
    dayActiveAria: "{day}: закрыто номеров — {count}",
    dayEmptyAria: "{day}: нет закрытых номеров"
  },
  fileCard: {
    openInBrowser: "Открыть в браузере",
    // Та же кнопка в узкой карточке, где длинная подпись не помещается.
    openShort: "Открыть",
    download: "Скачать файл",
    notUploaded: "Файл пока не загружен.",
    docxHint: "Предпросмотра для DOCX нет — откройте или скачайте файл."
  },
  pdf: {
    error: "Не удалось показать предпросмотр — файл открывается кнопкой выше.",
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
    title: "Schedule"
  },
  homeworks: {
    title: "My homework",
    migrationNotice: "The homework section will appear once the database is updated to the latest version.",
    gone: "This homework no longer exists: your teacher cancelled it.",
    emptyTitle: "No homework assigned yet",
    emptyHint: "Homework your teacher assigns will show up here."
  },
  homework: {
    backToAll: "← All homework",
    deadlineUntil: "due {date}",
    solvedOf: "{solved} of {total} done",
    withMistakes: " · with mistakes: {n}",
    numbers: "Problems",
    downloadTasks: "Download problems",
    overdueStillOpen: "The deadline has passed, but you can still hand in this homework — your teacher will see it was submitted late.",
    theory: "Topic theory",
    theoryForTopic: "Theory: {topic}",
    numberCountForms: ["{n} problem", "{n} problems"],
    statusHint: "Marks come from the AI check of your photos; your teacher can adjust them.",
    statusHintTeacher: "Your teacher sets the marks."
  },
  info: {
    ege: "EGE",
    oge: "OGE",
    egeMeta: "Advanced maths. EGE (Unified State Exam) — the school-leaving exam, taken at 17–18.",
    ogeMeta: "OGE (Main State Exam) — the exam after the ninth year of school, taken at 15–16."
  },
  lesson: {
    title: "Lesson",
    noLessonTitle: "No lesson right now",
    nextLesson: "Next lesson — {date}",
    nextLessonToday: "Next lesson — today, {time}",
    nextLessonTomorrow: "Next lesson — tomorrow, {time}",
    opensBefore: "Classwork will appear here {minutes} min before the lesson starts.",
    noUpcoming: "Once your teacher schedules a lesson or you sign up for an open one, classwork will appear here.",
    openSchedule: "Schedule",
    liveUntil: "On until {time}",
    timeRange: "{start}–{end}",
    leadOne: "taught by {name}",
    leadMany: "taught by {names}",
    joinPendingTitle: "Waiting for the teacher",
    joinPending: "Your request to join “{title}” has been sent. As soon as the teacher lets you in, classwork will open here.",
    autoRefresh: "No need to reload — the lesson will open on its own."
  },
  number: {
    back: "← Back",
    title: "Problem {number}"
  },
  theory: {
    title: "Theory",
    emptyTitle: "No theory files yet.",
    emptyHint: "As soon as your teacher attaches theory to a topic, it will appear here."
  },
  deadlineList: {
    overdueBadge: "Overdue",
    handedInBadge: "Handed in, awaiting a check",
    withMistakes: "with mistakes: {n}",
    metaDue: "due {date}",
    metaSolved: "{solved} of {total} done",
    open: "Open homework"
  },
  upcoming: {
    title: "Upcoming homework",
    empty: "No homework assigned yet.",
    overdueCount: "Overdue: {n}",
    all: "All homework"
  },
  statusBadge: {
    unmarked: "Not marked"
  },
  daysLeft: {
    today: "due today",
    forms: ["{n} day left", "{n} days left"]
  },
  examInfo: {
    scaleTitle: "Raw → scaled score",
    threshold: "The framed cell is the pass mark: {primary} raw points — {secondary} scaled. Fewer means the exam is failed.",
    tasksTitle: "Raw points for each task",
    gradesTitle: "Grade by raw score",
    grade: "Grade {grade}",
    pointsForms: ["point", "points"],
    egeTasks: [
      "Tasks 1–12",
      "Tasks 13, 15, 16",
      "Tasks 14 and 17",
      "Tasks 18 and 19"
    ],
    ogeTasks: [
      "Tasks 1–19 (part 1)",
      "Tasks 20–25 (part 2, full solution)"
    ],
    ogeGrade3Note: "with at least 2 points from geometry (tasks 15–19, 23–25)"
  },
  submissions: {
    deadlineUntil: "due {date}",
    solvedOf: "{solved} of {total} done",
    withMistakes: " · with mistakes: {n}",
    photos: " · Photos: {count}",
    open: "Open homework",
    numberAria: "No. {number} — {status}",
    numberUnmarked: "not marked yet",
    allDone: "All homework is done — nothing new yet.",
    archived: "Completed homework ({count})"
  },
  numberCard: {
    noteSaveFailed: "Could not save the note.",
    noteOffline: "No connection to the server. The note will save itself once it's back — keep this page open.",
    statusHint: "Marks come from the AI check of your photos; your teacher can adjust them.",
    statusHintTeacher: "Your teacher sets the marks.",
    mistakesHint: "“With mistakes” means solved, but not on the first try or with slips.",
    conditionInPdf: "The statement is in the {link}",
    conditionPdfLink: "topic's problem PDF",
    saving: "Saving…",
    saved: "Saved",
    notePlaceholder: "Note — your teacher will see it: what's unclear, what to ask…",
    noteOwner: "Note, your teacher can see it",
    noteAria: "Note for problem {number}"
  },
  notifications: {
    justNow: "just now",
    minutesAgo: "{n} min ago",
    today: "today, {time}",
    dateTime: "{date}, {time}",
    aria: "Notifications",
    ariaUnreadForms: ["Notifications: {n} unread", "Notifications: {n} unread"],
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
    byTeacher: "Your teacher will check the solution",
    byTeacherHint: "Attach your photos and they'll be notified.",
    byTeacherSent: "Your photos are in, your teacher can see them. You'll get a notification once they are checked.",
    byTeacherDone: "Your teacher has checked the solution",
    byTeacherDoneHint: "The marks are next to the problems below. Once you have corrected the mistakes, attach new photos.",
    whyOwn: "AI finds mistakes in a minute. If you change your mind, turn it on.",
    whyParent: "AI checking is off: this is your parent's decision.",
    whyUnderAge: "AI checking is for students aged 14 and over. Tell your teacher when you turn 14.",
    turnOn: "Turn on AI checking",
    previousCheck: "Previous AI check",
    subtitle: "Compares your photos with the answer key",
    needPhotos: "Attach solution photos first",
    needNewPhotos: "To check again, attach new photos",
    running: "Checking…",
    starting: "Starting…",
    start: "Check solution",
    statusRunning: "Solution check in progress.",
    statusDone: "Check finished. Correct: {correct}, to redo: {incorrect}, for your teacher to check: {uncertain}.",
    statusDoneEmpty:
      "None of the assigned problems were found in these photos. They went to the check history — attach the next batch.",
    statusFailed: "Check failed.",
    runningHint: "Checking your solution — this usually takes up to a minute. The page refreshes on its own.",
    pollBroken: "Can't get the check status — the connection to the server keeps dropping. Reload the page in a minute.",
    checkedAt: "Checked: {date}",
    correctCount: "Correct {n}",
    incorrectCount: "Redo {n}",
    uncertainCount: "For your teacher to check: {n}",
    answer: "Answer: {answer}",
    redo: "Redo No. {number}",
    redoHint: "Then attach a new photo of your solution and run the check again."
  },
  checkErrors: {
    fallback: "The check failed — something broke on our side. Try again, and if it still fails, message your teacher.",
    interrupted: "The check was interrupted. Send your solution for checking again.",
    disabled: "AI checks are turned off right now. Show your solution to your teacher.",
    noConsent: "AI checking is off for you. Your photos are saved — your teacher will check the solution.",
    timeout: "The check took too long and was stopped. Wait a couple of minutes and run it again.",
    quota: "The AI check limit has been reached for now. Try later or message your teacher — they'll check it by hand.",
    unavailable: "The check service is unavailable or overloaded right now. Try again in a few minutes.",
    queue: "Too many checks are running at once. Wait a couple of minutes and start the check again.",
    image: "Could not read the solution photos. Retake the pages in good light, without glare, and upload them again."
  },
  uncertainComment: "Could not confidently read the solution from the photo. Show it to your teacher — they'll check it by hand.",
  hiddenComment: "There is a mistake in the solution. Go through your steps again or ask your teacher.",
  notCheckedComment: "Your solution is in without an AI check. Your teacher will look at it.",
  solutionFiles: {
    preparing: "Preparing photos…",
    fileRejected: "Not supported: {names}. Attach a photo (JPG, PNG, HEIC, WEBP) or a PDF.",
    fileUnreadable: "Could not open: {names}. Save the file as JPG and attach it again.",
    pdfPagesSkipped: "Not all PDF pages fit: the first ones were taken, {count} more didn't fit.",
    pageForms: ["{n} page", "{n} pages"],
    noName: "Photograph only the solution, without your surname on the sheet."
  },
  photos: {
    gallery: {
      title: "Solution photos · {n}",
      pending: "Waiting for a check",
      reviewed: "Reviewed by the teacher · {date}",
      checked: "Checked · sent {date}",
      failed: "Check failed · sent {date}",
      running: "Being checked · sent {date}",
      late: "after the deadline",
      showAll: "Show all photos ({n})",
      showLess: "Collapse",
      earlierTitle: "Already sent for a check · {n}",
      earlierHint: "These photos are saved — your teacher sees them in your homework."
    },
    title: "Solution photos",
    subtitle: "No need to hand it in separately: your teacher sees the photos right away.",
    uploadFailed: "Could not upload the photos.",
    deleteFailed: "Could not delete the photo.",
    uploading: "Uploading…",
    limitReached: "Batch limit — {max} photos. Send them for a check, then you can attach more",
    limitReachedTeacher: "You can attach {max} photos to one homework. To add more, remove the ones you don't need",
    dropHint: "Drop photos or a PDF here, or click to choose",
    touchHint: "Tap to choose a photo or PDF, or take a photo of your solution",
    dragTitle: "Release to upload",
    successTitle: "Files added",
    upTo: "Up to {max} photos per check · JPG, PNG, HEIC, WEBP or PDF (one page per photo). After the check the photos move to history and you can attach the next ones.",
    upToTeacher: "Up to {max} photos · JPG, PNG, HEIC, WEBP or PDF (one page per photo).",
    takePhotoAria: "Take a photo of the homework solution",
    pickAria: "Choose a photo or PDF of the homework solution",
    cameraTitle: "Homework solution",
    deleteAria: "Delete photo",
    deleteTitle: "Delete photo?",
    deleteDescription: "The solution photo will be deleted. This can't be undone.",
    retryUpload: "Try again",
    removeFailedAria: "Remove the photo that wasn't sent",
    notSentForms: ["{n} photo not sent", "{n} photos not sent"]
  },
  photoCrop: {
    title: "Crop photo",
    counter: "Photo {n} of {total}",
    hint: "Drag the corners or edges of the frame so only the solution is left",
    loading: "Opening the photo…",
    frameAria: "Crop frame. Arrow keys move the frame, Shift with arrow keys resizes it",
    rotate: "Rotate",
    rotateAria: "Rotate the photo 90° clockwise",
    reset: "Reset",
    resetAria: "Reset the frame and rotation",
    skip: "Don't crop",
    skipAria: "Add the photo without cropping",
    cancelAria: "Don't add this photo",
    done: "Done",
    applying: "Cropping…"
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
        unsupported: "This browser can't take photos on the site. Use the phone camera or pick a photo from the gallery.",
        unknown: "Could not turn the camera on. Try again or use the phone camera.",
        captureFailed: "The shot didn't work. Try again."
      }
    },
    stagedPhotoAlt: "Solution photo {n}",
    removePhotoAria: "Remove photo {n}",
    stagedCount: "{n} of {max} photos — check and submit",
    upTo: "Up to {max} photos · camera, photo or PDF · JPG, PNG, HEIC, WEBP.",
    summary:
      "{closed} of {total} done. Submit solutions as photos — the check shows the result, and your teacher reviews anything unclear.",
    summaryTeacher: "{closed} of {total} done. Submit solutions as photos — your teacher will look at them.",
    summaryDone: "All problems done: {closed} of {total}.",
    summaryDoneMain: "Main problems done: {closed} of {total}.",
    pollBroken: "Can't get the check status — the connection to the server keeps dropping. Reload the page in a minute.",
    mainPart: "Main part",
    noItems: "Your teacher hasn't put the set together yet — the problems will appear here on their own, no need to reload.",
    extraPart: "Extra part",
    extraChip: "extra",
    extraLocked: "Extra problems unlock once you finish the main ones",
    extraLockedHint: "{count} to go.",
    problemForms: ["{n} problem", "{n} problems"]
  },
  weekly: {
    title: "Streak and rhythm",
    dayForms: ["{n} day", "{n} days"],
    solvedTodayForms: ["{n}\u00a0problem done today", "{n}\u00a0problems done today"],
    noSolvedToday: "No problems done today yet",
    goalDays: "Goal: {days} in a row",
    maxColor: "Top colour reached",
    goalHint: "Then the flame changes colour",
    keepAlive: "Submit homework for a check or solve a problem in a lesson — your streak stays alive",
    igniteToday: "Submit homework for a check or solve a problem in a lesson — your streak lights up",
    igniteTeacher: "Your streak lights up when your teacher marks a problem",
    keepAliveTeacher: "Your streak stays alive if your teacher marks a problem today",
    streakHeadline: "{days} in a row",
    teacherMarksCount: "Your teacher's marks count too",
    igniteFirst: "Light up your first day",
    weekSolved: "Last 7 days: {solved} solved",
    weekSolvedWithMistakes: "Last 7 days: {solved} solved, {mistakes} with mistakes",
    weekEmpty: "No problems done in the last 7 days",
    dayActiveAria: "{day}: problems done — {count}",
    dayEmptyAria: "{day}: no problems done"
  },
  fileCard: {
    openInBrowser: "Open in browser",
    openShort: "Open",
    download: "Download file",
    notUploaded: "No file uploaded yet.",
    docxHint: "There is no preview for DOCX — open or download the file."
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
