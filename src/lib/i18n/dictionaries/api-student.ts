// JSON-ошибки API ученика: app/api/student/**, app/api/realtime.
// Общие тексты — в api-common.ts. Английская версия типизирована русской.
export const apiStudentRu = {
  // Ученик разрешает или выключает нейросеть (app/api/student/ai-consent).
  aiConsent: {
    blocked: "Проверка нейросетью выключена: так решил родитель или учитель.",
    tooOften: "Слишком много изменений за сутки. Попробуй завтра.",
    failed: "Ответ не записался. Попробуй ещё раз."
  },
  // Загрузка фото решения — общие тексты для сдач ДЗ и номеров урока.
  upload: {
    multipartExpected: "Ожидается multipart-загрузка фотографий.",
    contentLengthRequired: "Для загрузки фотографий обязателен Content-Length.",
    contentLengthInvalid: "Некорректный Content-Length.",
    bodyTooLarge: "Суммарный размер загрузки не должен превышать 15 МБ.",
    invalidPhotoData: "Некорректные данные для загрузки фото.",
    photosTooLarge: "Суммарный размер фотографий не должен превышать 15 МБ.",
    onlyPngOrJpg: "Можно загружать только фото в формате PNG или JPG.",
    // Подходит не только PNG и JPG: остальные форматы сервер переводит в JPEG сам.
    unsupportedSolutionFile:
      "Файл «{name}» не подходит. Прикрепи фото (JPG, PNG, HEIC, WEBP) или PDF.",
    convertFailed: "Не удалось открыть «{name}» — файл повреждён или это не фото. Сохрани его как JPG и прикрепи снова.",
    photoTooManyPixels:
      "Фото «{name}» слишком большое по разрешению (больше 60 мегапикселей). Уменьши его или сделай снимок экрана и прикрепи снова.",
    fileRejected: "Файл не прошёл проверку.",
    serverBusy: "Сервер занят: сейчас обрабатывается слишком много фото. Попробуй ещё раз через минуту.",
    uploadsInProgress: "Прошлые фото ещё загружаются. Подожди немного и попробуй ещё раз.",
    // Формы для plural(): «не больше {n} фото».
    photoCount: ["{n} фото", "{n} фото", "{n} фото"],
    // {what} для apiCommon.migrationMissing.
    photoTable: "Таблица фото"
  },
  homeworkChecks: {
    queueFull: "Очередь автопроверки переполнена. Попробуй через несколько минут.",
    // Личный дневной лимит ученика (lib/ai-personal-limits.ts); фото остаются при ДЗ, учитель их видит.
    dailyLimit: "На сегодня твои автопроверки закончились. Фото сохранены — учитель их видит. Запустить проверку снова можно будет завтра.",
    disabled: "Автопроверка сейчас отключена. Фото сохранены — решение проверит учитель.",
    // Нейросеть этому ученику не разрешена или выключена (lib/legal/consent.ts).
    noConsent: "Проверка нейросетью сейчас выключена. Фото сохранены — решение проверит учитель.",
    invalidData: "Некорректные данные для проверки.",
    checkTable: "Таблица проверок",
    alreadyRunning: "Проверка уже идёт — дождись результата.",
    photosChanged: "Набор фото изменился. Запусти проверку ещё раз.",
    attachPhotosFirst: "Сначала прикрепи фото решения.",
    noNumbers: "В этом ДЗ нет номеров для проверки.",
    editInProgress: "Учитель прямо сейчас меняет это ДЗ. Обнови страницу через минуту и запусти проверку снова."
  },
  homeworkSubmissions: {
    // {count} — результат plural() по upload.photoCount.
    photoLimit: "К одному ДЗ можно прикрепить не больше {count}.",
    invalidDeleteData: "Некорректные данные для удаления фото.",
    concurrentChange: "Другой запрос одновременно изменил фотографии. Загрузи ещё раз.",
    photoNotFound: "Фото не найдено."
  },
  lessonSubmissions: {
    // Сдача с доски (решение владельца 19.12.2026).
    boardNothingToSubmit: "Сейчас нечего сдавать: все номера уже приняты или проверяются.",
    boardEmptyArea: "В рамке ничего нет — обведи своё решение.",
    boardForeignSheet: "Это лист другого ученика — сдать можно решение со своего или общего листа.",
    boardSnapshotFailed: "Не получилось сделать снимок доски. Попробуй ещё раз или сдай фото на вкладке «Занятие».",
    boardBusy: "Сервер сейчас занят. Попробуй сдать ещё раз через минуту.",
    queueFull: "Очередь проверки переполнена. Попробуй через несколько минут.",
    photoLimit: "К одному номеру можно прикрепить не больше {count}.",
    itemNotFound: "Номер занятия не найден.",
    lessonNotActive: "Занятие сейчас не идёт — сдать решение нельзя.",
    submissionTable: "Таблица сдач",
    alreadyAccepted: "№ {number} уже принят.",
    extraPartLocked: "Дополнительная часть откроется, когда будет закрыта основная.",
    alreadyRunning: "Проверка этого номера уже идёт — дождись результата.",
    concurrentChange: "Другой запрос одновременно изменил сдачу. Загрузи ещё раз."
  },
  lesson: {
    notActive: "Занятие сейчас не идёт."
  },
  // Запись на открытое занятие из календаря.
  lessonSignup: {
    full: "Свободных мест не осталось.",
    closed: "Записаться можно только до начала занятия. На идущее — попросись, и учитель решит.",
    cancelClosed: "Занятие уже началось — отменить запись нельзя.",
    cancelHasWork: "На этом занятии уже есть твои решения — отменить запись нельзя.",
    failed: "Не удалось записаться. Попробуй ещё раз.",
    cancelFailed: "Не удалось отменить запись. Попробуй ещё раз."
  },
  // Просьба присоединиться к уже идущему открытому занятию.
  lessonJoinRequest: {
    full: "Свободных мест не осталось.",
    closed: "Попроситься уже нельзя: занятие завершилось.",
    declined: "Учитель уже отказал тебе на этом занятии.",
    failed: "Не удалось отправить просьбу. Попробуй ещё раз.",
    withdrawNotFound: "Просьбу уже рассмотрели или отозвали.",
    withdrawFailed: "Не удалось отозвать просьбу. Попробуй ещё раз."
  },
  topicStatus: {
    statusReadOnly: "Отметки ставит автопроверка по фото, учитель может их поправить.",
    invalidData: "Некорректные данные для сохранения номера.",
    numberNotFound: "Номер задания для этой темы не найден."
  },
  findNumber: {
    invalidNumber: "Введи корректный номер.",
    notFound: "Такой номер не найден."
  },
  realtime: {
    tooManyConnections: "Слишком много одновременных realtime-соединений."
  }
};

export const apiStudentEn: typeof apiStudentRu = {
  aiConsent: {
    blocked: "AI checking is off: this is your parent's or teacher's decision.",
    tooOften: "Too many changes in one day. Try again tomorrow.",
    failed: "The answer wasn't saved. Please try again."
  },
  upload: {
    multipartExpected: "A multipart photo upload is expected.",
    contentLengthRequired: "Content-Length is required for photo uploads.",
    contentLengthInvalid: "Invalid Content-Length.",
    bodyTooLarge: "The total upload size must not exceed 15 MB.",
    invalidPhotoData: "Invalid photo upload data.",
    photosTooLarge: "The total size of the photos must not exceed 15 MB.",
    onlyPngOrJpg: "Only PNG or JPG photos can be uploaded.",
    unsupportedSolutionFile: "“{name}” isn't supported. Attach a photo (JPG, PNG, HEIC, WEBP) or a PDF.",
    convertFailed: "Could not open “{name}” — the file is damaged or isn't a photo. Save it as JPG and attach it again.",
    photoTooManyPixels:
      "The photo “{name}” has too high a resolution (over 60 megapixels). Make it smaller or take a screenshot and attach it again.",
    fileRejected: "The file failed validation.",
    serverBusy: "The server is busy processing too many photos right now. Try again in a minute.",
    uploadsInProgress: "Your previous photos are still uploading. Wait a moment and try again.",
    photoCount: ["{n} photo", "{n} photos"],
    photoTable: "The photo table"
  },
  homeworkChecks: {
    queueFull: "The AI check queue is full. Try again in a few minutes.",
    dailyLimit: "You've used all your AI checks for today. Your photos are saved and your teacher can see them. You can start a check again tomorrow.",
    disabled: "AI checking is switched off right now. Your photos are saved — your teacher will check the solution.",
    noConsent: "AI checking is currently off. Your photos are saved — your teacher will check the solution.",
    invalidData: "Invalid check data.",
    checkTable: "The check table",
    alreadyRunning: "A check is already running. Wait for the result.",
    photosChanged: "The set of photos has changed. Start the check again.",
    attachPhotosFirst: "Attach a solution photo first.",
    noNumbers: "This homework has no problems to check.",
    editInProgress: "Your teacher is changing this homework right now. Refresh the page in a minute and start the check again."
  },
  homeworkSubmissions: {
    photoLimit: "You can attach at most {count} to one homework.",
    invalidDeleteData: "Invalid photo deletion data.",
    concurrentChange: "Another request changed the photos at the same time. Upload again.",
    photoNotFound: "Photo not found."
  },
  lessonSubmissions: {
    boardNothingToSubmit: "Nothing to submit right now: all problems are accepted or being checked.",
    boardEmptyArea: "There's nothing inside the frame — draw it around your solution.",
    boardForeignSheet: "This is another student's sheet — you can submit a solution from your own or the shared sheet.",
    boardSnapshotFailed: "Couldn't capture the whiteboard. Try again or submit a photo on the Lesson tab.",
    boardBusy: "The server is busy right now. Try submitting again in a minute.",
    queueFull: "The check queue is full. Try again in a few minutes.",
    photoLimit: "You can attach at most {count} to one problem.",
    itemNotFound: "Lesson problem not found.",
    lessonNotActive: "The lesson isn't in progress right now, so you can't submit a solution.",
    submissionTable: "The submission table",
    alreadyAccepted: "Problem {number} has already been accepted.",
    extraPartLocked: "The extra part unlocks once the main part is done.",
    alreadyRunning: "This problem is already being checked. Wait for the result.",
    concurrentChange: "Another request changed the submission at the same time. Upload again."
  },
  lesson: {
    notActive: "The lesson isn't in progress right now."
  },
  lessonSignup: {
    full: "No places left.",
    closed: "You can only sign up before the lesson starts. Once it is on, ask to join and the teacher will decide.",
    cancelClosed: "The lesson has already started — you can no longer cancel.",
    cancelHasWork: "You have already handed in work for this lesson — you can no longer cancel.",
    failed: "Could not sign you up. Please try again.",
    cancelFailed: "Could not cancel your place. Please try again."
  },
  lessonJoinRequest: {
    full: "No places left.",
    closed: "It is too late to ask: the lesson is over.",
    declined: "The teacher has already declined your request for this lesson.",
    failed: "Could not send your request. Please try again.",
    withdrawNotFound: "The request has already been answered or withdrawn.",
    withdrawFailed: "Could not withdraw your request. Please try again."
  },
  topicStatus: {
    statusReadOnly: "The status is set by the AI check or by the teacher.",
    invalidData: "Invalid data for saving the problem.",
    numberNotFound: "Problem not found for this topic."
  },
  findNumber: {
    invalidNumber: "Enter a valid problem number.",
    notFound: "No such problem found."
  },
  realtime: {
    tooManyConnections: "Too many simultaneous realtime connections."
  }
};
