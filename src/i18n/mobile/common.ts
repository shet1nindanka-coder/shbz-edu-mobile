// Mobile-only strings shared by every area (docs/spec/09-data-i18n-math.md §3.5 "mobile overlay").
// Site texts stay in `dict.*`; this file holds (a) wording the site does not have at all and (b) native
// replacements for web-only wording ("page", "browser", drag & drop). Keep ru and en keys identical.
const ru = {
  actions: {
    retry: "Повторить",
    ok: "ОК",
    cancel: "Отмена",
    close: "Закрыть",
    done: "Готово",
    share: "Поделиться",
    showMore: "Показать ещё",
    openSettings: "Открыть настройки",
    // What a search or a filter has left empty.
    reset: "Сбросить",
    // The main button of a form whose numbers are not chosen yet (a new lesson, «Выдать»): it is live and leads to them.
    pickNumbers: "Выбрать номера",
    // … and what it says over itself when it is pressed, where they are before the eyes already.
    tickNumbers: "Отметьте номера галочкой",
    // The same of the wish for the AI where nothing else is known (100 R21): a press puts the caret into the field.
    writeWish: "Написать просьбу",
    // The search over a list of topics, in «Теория», in «Темы» and where a number is chosen.
    findTopic: "Найти тему"
  },
  // A list that is filtered by a typed word (the site's text of it went with its clean-up of 26.12.2026).
  nothingFound: "Ничего не нашлось",
  // The wish for the AI, one field in three forms — a new lesson, a homework, the numbers of one student in a lesson: an empty one is an answer
  // too, and nobody knew it. The site has three examples, and none of them says so.
  aiWish: "Например: логарифмы, 2 уровень. Пусто\u00a0— темы выберет ИИ",
  states: {
    loading: "Загрузка…",
    saving: "Сохраняем…"
  },
  // The strip over the app, one line; {time} — «17:45», of another day «26 дек., 17:45».
  offline: {
    banner: "Нет интернета",
    // The connection went while the app was open.
    since: "Нет интернета с {time}",
    // The app was opened without one: how old what it shows is.
    dataAt: "Нет интернета · данные на {time}",
    // Under `banner` on a page that has nothing to show yet.
    opensItself: "Откроется само, когда связь вернётся"
  },
  // The speed of a student, in the new lesson and in «О ученике». The name of the field says what it is for: with the hints off
  // teachers took it for a mark they had to give.
  speedForAi: "Скорость решения, для подбора ИИ",
  // «занимался 25 марта»: from the 31st day on a row says when, not how many days ago (`describeLastActive`). Keys: `guessNameGender`.
  lastActiveOn: { male: "занимался {when}", female: "занималась {when}", unknown: "активность: {when}" },
  // A note that is typed and kept by itself (a student's question has the same words in `m.student.note`).
  noteState: {
    saving: "Сохраняем…",
    saved: "Сохранено",
    queued: "Сохраним при подключении",
    retrying: "Не сохранено, повторим"
  },
  errors: {
    // Only for an exception that is not an `ApiError`; a lost connection and a failed server say `dict.connection` (96 R23).
    generic: "Что-то пошло не так. Попробуйте ещё раз.",
    fileNotFound: "Файл не найден или был удалён.",
    notImplemented: "Этот раздел ещё переносится с сайта. Загляните чуть позже.",
    exportFailed: "Не удалось сформировать отчёт. Попробуйте ещё раз.",
    retryIn: "Повторить можно через {time}.",
    secondForms: ["{n} секунду", "{n} секунды", "{n} секунд"]
  },
  files: {
    openInAnotherApp: "Открыть в другом приложении",
    share: "Поделиться файлом",
    downloading: "Скачиваем файл…",
    downloadFailed: "Не удалось скачать файл. Попробуйте ещё раз.",
    noAppToOpen: "На устройстве нет приложения, которое открывает такие файлы.",
    sharingUnavailable: "На этом устройстве нельзя поделиться файлом.",
    previewUnavailable: "Предпросмотр недоступен — откройте файл в другом приложении.",
    docxHint: "Файл Word откроется в приложении, установленном на устройстве.",
    fileOf: "{current} из {total}",
    previousFile: "Предыдущий файл",
    nextFile: "Следующий файл",
    openFailed: "Не удалось открыть файл. Попробуйте ещё раз.",
    imageFailed: "Не удалось показать изображение.",
    pdfExternalOnly: "На этом устройстве PDF открывается в отдельном приложении.",
    preparing: "Готовим файл…",
    untitled: "Файл",
    /** A file card button named after its slot: every topic shows two cards with the same buttons. */
    actionOf: "{action}: {slot}"
  },
  photos: {
    add: "Добавить фото",
    takePhoto: "Сделать фото",
    chooseFromGallery: "Выбрать из галереи",
    preparing: "Готовим фото…",
    cameraPermissionTitle: "Нужен доступ к камере",
    cameraPermissionBody: "Камера нужна, чтобы сфотографировать решение и отправить его на проверку.",
    galleryPermissionTitle: "Нужен доступ к фото",
    galleryPermissionBody: "Доступ к фото нужен, чтобы прикрепить снимок решения из галереи.",
    permissionDenied: "Доступ запрещён. Разрешите его в настройках устройства.",
    cameraUnavailable: "Камера на этом устройстве недоступна.",
    pickFailed: "Не удалось подготовить фото. Попробуйте выбрать его ещё раз.",
    openPhoto: "Открыть фото {name}",
    openPhotoOf: "Открыть фото {n} из {total}",
    removePhotoOf: "Удалить фото {n} из {total}",
    photoOf: "Фото {n} из {total}",
    // Spoken after the name of a tile that is on the phone alone.
    notUploaded: "не загружено",
    // A homework that is done and has no photo at all: solved on a lesson, or the photos have been erased since.
    noneHere: "Фото к этому ДЗ нет"
  },
  dateTime: {
    pickDate: "Выбрать дату",
    notSet: "не выбрано"
  },
  // The link above a screen title when the parent screen has no shorter name.
  back: "Назад",
  // Names of the number statuses — the site's words (owner 09.12.2026, 94 R3; `dict.status`): `label` — in
  // chips and next to a number, `group` — the heading of a group in «Все номера».
  statuses: {
    GREEN: { label: "решено", group: "Решено" },
    YELLOW: { label: "с ошибками", group: "С ошибками" },
    RED: { label: "не решено", group: "Не решено" },
    // `set` — the same group where the numbers nobody has given stand apart («Сейчас не заданы»): what is left is his homework.
    none: { label: "не отмечено", group: "Не отмечено", set: "Заданы" },
    // «Не решено · 4», «31 решено»
    groupCount: "{label} · {n}",
    barPart: "{n} {label}"
  },
  // A second press on the lit mark takes it off (05 §1.3): the line that says so, with the way back.
  marks: {
    // The write is on its way: «снята» is said when it is.
    removing: "Снимаем…",
    removed: "Отметка снята",
    putBack: "Вернуть",
    // A mark the server has not taken: next to its number …
    notSaved: "Отметка не сохранилась",
    notRemoved: "Отметка не снята",
    // … and on the card over the page. {numbers} — «010206, 010207».
    lostOne: "Отметка не сохранилась: № {numbers}",
    lostMany: "Отметки не сохранились: № {numbers}",
    lostRemovedOne: "Отметка не снята: № {numbers}",
    lostRemovedMany: "Отметки не сняты: № {numbers}",
    // In a class: «Полина — 010206, 010207; Захар — 521».
    lostOf: "{name} — {numbers}",
    lostInClass: "Не\u00a0сохранилось: {list}",
    // Marks that were to be taken off and stand as they stood: «не сохранилась» was read as the mark itself.
    lostRemovedInClass: "Не\u00a0снято: {list}",
    // After the first four.
    lostMore: "и ещё {n}",
    // The way on from the marks of one number (`MarkFooter`).
    next: "Дальше: № {n}",
    // A yellow number counts as done, and nothing on the button says so. {redo} — the word of the mark that gives it back.
    mistakesMean: "Засчитан: решён не с первого раза или с недочётами. Чтобы переделать — «{redo}»."
  },
  numbers: {
    all: "Все номера",
    leftOf: "Осталось {left} из {total}",
    allSolved: "Все номера решены",
    // Nothing is left, and one of them is yellow: «решено» is the word of the green mark alone.
    allDone: "Все номера засчитаны",
    doneOf: "{done}/{total}",
    tileA11y: "{number}, {status}",
    // Over tiles that show only the last three digits.
    prefix: "Номера начинаются с {prefix}",
    // Numbers a homework does not take, folded after the ones that can be picked.
    counted: "Уже засчитаны ({n})",
    allCounted: "Все номера темы уже засчитаны",
    // Nothing is left to pick, but not all of it is counted: what he has already stands under this line, its fold open.
    noneFree: "Свободных номеров в теме нет",
    // … and before them those he has at a lesson or at home and has not solved.
    given: "Уже заданы ({n})",
    // Under the select of a topic: its level, one word that names the control, and a field for a number that is known («№»).
    level: "Уровень",
    allLevels: "Все уровни",
    allLevelsShort: "Все",
    find: "Номер задачи",
    notThere: "№\u00a0{n} нет",
    // … because the lesson or the homework has it already.
    alreadyThere: "№\u00a0{n} уже добавлен",
    // A chip of what is picked (`PickedNumbers`), and the row of them.
    picked: "Выбранные номера",
    unpick: "Убрать № {n}",
    // A mark that was there before this homework was touched: on its number, on the whole of it.
    oldMark: "Отметка — с прошлой работы",
    oldMarks: "Отметки — с прошлых работ"
  },
  // Why a number may not be a new one for the student (`useStudentNumberFacts`).
  numberFacts: {
    // {when} — «сегодня», «вчера», «24 дек.».
    onLesson: "На занятии {when}, ещё без отметки",
    // A prepared lesson that has not begun; {when} — «завтра, 19:00», «30 дек., 12:00».
    onLessonAhead: "На занятии {when}",
    // A homework whose deadline has passed, one of them that was sent in time and waits for the teacher, and one that has no deadline at all.
    inOverdue: "Уже в ДЗ до {date}, просрочено",
    inSent: "Уже в ДЗ до {date}, ждёт проверки",
    inHomework: "Уже в ДЗ"
  },
  // The row of a lesson in the lists of the staff (`@/components/lesson-row`).
  lesson: {
    // Of a lesson of the coming week (`waitsForNumbers`).
    noNumbers: "номеров пока нет",
    // The same when only some of its students have none (`useMissingNumbers`).
    missing: "у {n} нет номеров",
    // As on the page of the lesson (`m.planner.planState.pickFailed`); with several students — how many.
    pickFailed: "ИИ не подобрал номера",
    pickFailedFor: ["ИИ не подобрал номера · {n} ученик", "ИИ не подобрал номера · {n} ученика", "ИИ не подобрал номера · {n} учеников"] as string[],
    // Spoken after it. The site says «доску занятия» and means the page (102 · 1.11).
    pickFailedHint: "Откройте занятие: там видно, что не получилось, и можно повторить",
    // For the developer, who sees everybody's. With the verb, or the name reads as one more student.
    ledBy: "ведёт {name}",
    ledByMore: "ведёт {name} и\u00a0ещё\u00a0{n}",
    // Spoken in place of the line above: who the others are.
    ledByAll: "ведут {names}",
    noLeader: "без ведущего",
    ledByDeveloper: "ведёт разработчик"
  },
  // What a statement says about itself when it cannot be shown whole.
  math: {
    brokenFormula: "Формула записана с ошибкой",
    // The student reads it right over the red verdict of his own work.
    brokenFormulaStudent: "Ошибка в условии, не у тебя. Спроси учителя",
    // Where there is nothing to ask about: the number is counted, or nobody has set it (`brokenNote="calm"`).
    brokenFormulaCalm: "Ошибка в условии, не у тебя",
    noStatement: "Условия на платформе нет",
    // To the student, in the very place of the statement (102 · 1.7): while the number is his to solve and somebody hears him …
    noStatementStudent: "Условия пока нет, спроси учителя",
    // … and of one that is counted, or that nobody has set him.
    noStatementCalm: "Условия пока нет"
  },
  // The one caption of a homework row (`deadlineCaption`). Weekdays are in the genitive («до пятницы»).
  deadline: {
    // The button of a homework form that has no deadline yet, and the first line of its date sheet.
    set: "Поставить срок",
    again: "Как в прошлый раз: {when}",
    none: "без срока",
    done: "выполнено",
    today: "сегодня до {time}",
    tomorrow: "завтра до {time}",
    weekday: "до {weekday}",
    weekdays: ["понедельника", "вторника", "среды", "четверга", "пятницы", "субботы", "воскресенья"],
    date: "до {date}",
    withTime: "{text}, {time}",
    overdueToday: "просрочено сегодня",
    overdue: "просрочено {days}",
    dayForms: ["{n} день", "{n} дня", "{n} дней"] as string[]
  },
  // «Расписание» of every role (`@/domain/schedule-days`, `@/components/month-calendar`).
  schedule: {
    // Over the open lessons of a student who has none of his own ahead.
    noneOwn: "Твоих занятий впереди нет",
    // Spoken with a day of the month: the diamond of a homework.
    homeworks: "ДЗ: {n}",
    // The two arrows beside the name of the picked day.
    prevDay: "Предыдущий день",
    nextDay: "Следующий день",
    // Where the past of a schedule begins (`scheduleReach`): under the last of the past lessons, and in an earlier day. {date} — «13 ноября».
    reach: "Занятия здесь видны с\u00a0{date}",
    // What the marks of the month mean (102 · 1.13), one word at each of them under the grid: of the student …
    legendOwnStudent: "твоё занятие",
    legendOpen: "открытое",
    legendDeadline: "срок ДЗ",
    // … and of the teacher.
    legendOwnTeacher: "вы ведёте",
    legendOthers: "другие",
    // Spoken with a day that has several of his own (102 · 9.7); of one it is «Твоё занятие» / «Вы ведёте».
    ownManyStudent: "твоих: {n}",
    ownManyTeacher: "вы ведёте: {n}",
    // The end of a lesson in the place of its length (102 · 3.3), under its hour and in a caption.
    until: "до {time}",
    // The hour of a homework among the lessons (102 · 4.11), where theirs begin.
    dueBy: "до {time}"
  },
  // What the student is told about a lesson that was moved (`useLessonMove`).
  lessonMove: {
    was: "Перенесено: было {when}",
    // Moved, but the phone did not see the old time.
    byTeacher: "Перенесено учителем"
  },
  // «Согласия родителей» over a list of students (`ConsentCounterRow`): how many, before whom it is about; the site's sentence is spoken.
  consents: {
    answered: "Ответили {n} из {total}",
    answeredOfAll: "Ответили {n} из {total}, всего учеников {all}"
  },
  // The screens of the legal documents; their own words come from `@/lib/legal` and `dict.legal` alone.
  legal: {
    // The button that leads to a section of a long text, and the title of its list.
    sections: "Разделы",
    // The row of the rules in «Документы» of a teacher; the site's whole sentence is spoken.
    accepted: "приняты {date}"
  },
  // Local reminders whose words are shared by the shell and the schedule.
  reminders: {
    lessonSoonBody: "{title}. Вход откроется в {time}"
  },
  a11y: {
    goBack: "Вернуться назад",
    loading: "Идёт загрузка"
  }
};

const en: typeof ru = {
  actions: {
    retry: "Retry",
    ok: "OK",
    cancel: "Cancel",
    close: "Close",
    done: "Done",
    share: "Share",
    showMore: "Show more",
    openSettings: "Open settings",
    reset: "Reset",
    pickNumbers: "Pick the problems",
    tickNumbers: "Tick the problems in the list",
    writeWish: "Write a request",
    findTopic: "Find a topic"
  },
  nothingFound: "Nothing found",
  states: {
    loading: "Loading…",
    saving: "Saving…"
  },
  offline: {
    banner: "No internet",
    since: "No internet since {time}",
    dataAt: "No internet · data as of {time}",
    opensItself: "It will open by itself once you are back online"
  },
  aiWish: "E.g. logarithms, level 2. Empty\u00a0— the AI picks the topics",
  speedForAi: "Solving speed, for AI picks",
  lastActiveOn: { male: "active on {when}", female: "active on {when}", unknown: "active on {when}" },
  noteState: {
    saving: "Saving…",
    saved: "Saved",
    queued: "Will save when online",
    retrying: "Not saved yet, retrying"
  },
  errors: {
    generic: "Something went wrong. Please try again.",
    fileNotFound: "The file was not found or has been deleted.",
    notImplemented: "This section is still being brought over from the website. Please check back later.",
    exportFailed: "Could not build the report. Please try again.",
    retryIn: "You can retry in {time}.",
    secondForms: ["{n} second", "{n} seconds"]
  },
  files: {
    openInAnotherApp: "Open in another app",
    share: "Share file",
    downloading: "Downloading the file…",
    downloadFailed: "Could not download the file. Please try again.",
    noAppToOpen: "No app on this device can open this kind of file.",
    sharingUnavailable: "Sharing files is not available on this device.",
    previewUnavailable: "No preview available — open the file in another app.",
    docxHint: "The Word file will open in an app installed on your device.",
    fileOf: "{current} of {total}",
    previousFile: "Previous file",
    nextFile: "Next file",
    openFailed: "Could not open the file. Please try again.",
    imageFailed: "Could not show the image.",
    pdfExternalOnly: "On this device a PDF opens in a separate app.",
    preparing: "Preparing the file…",
    untitled: "File",
    actionOf: "{action}: {slot}"
  },
  photos: {
    add: "Add a photo",
    takePhoto: "Take photo",
    chooseFromGallery: "Choose from gallery",
    preparing: "Preparing the photo…",
    cameraPermissionTitle: "Camera access needed",
    cameraPermissionBody: "The camera is used to photograph your solution and send it for checking.",
    galleryPermissionTitle: "Photo access needed",
    galleryPermissionBody: "Photo access is used to attach a picture of your solution from the gallery.",
    permissionDenied: "Access denied. Allow it in the device settings.",
    cameraUnavailable: "The camera is not available on this device.",
    pickFailed: "Could not prepare the photo. Please pick it again.",
    openPhoto: "Open photo {name}",
    openPhotoOf: "Open photo {n} of {total}",
    removePhotoOf: "Remove photo {n} of {total}",
    photoOf: "Photo {n} of {total}",
    notUploaded: "not uploaded",
    noneHere: "No photos for this homework"
  },
  dateTime: {
    pickDate: "Pick a date",
    notSet: "not set"
  },
  back: "Back",
  statuses: {
    GREEN: { label: "solved", group: "Solved" },
    YELLOW: { label: "with mistakes", group: "With mistakes" },
    RED: { label: "not solved", group: "Not solved" },
    none: { label: "not marked", group: "Not marked", set: "Assigned" },
    groupCount: "{label} · {n}",
    barPart: "{n} {label}"
  },
  marks: {
    removing: "Removing…",
    removed: "Mark removed",
    putBack: "Put back",
    notSaved: "Mark not saved",
    notRemoved: "Mark not removed",
    lostOne: "Mark not saved: No. {numbers}",
    lostMany: "Marks not saved: No. {numbers}",
    lostRemovedOne: "Mark not removed: No. {numbers}",
    lostRemovedMany: "Marks not removed: No. {numbers}",
    lostOf: "{name} — {numbers}",
    lostInClass: "Not\u00a0saved: {list}",
    lostRemovedInClass: "Not\u00a0removed: {list}",
    lostMore: "and {n} more",
    next: "Next: No. {n}",
    mistakesMean: "Counted: solved not on the first try or with slips. To have it redone, mark “{redo}”."
  },
  numbers: {
    all: "All problems",
    leftOf: "{left} of {total} left",
    allSolved: "All problems are solved",
    allDone: "All problems are done",
    doneOf: "{done}/{total}",
    tileA11y: "{number}, {status}",
    prefix: "Numbers start with {prefix}",
    counted: "Already counted ({n})",
    allCounted: "Every problem of the topic is counted",
    noneFree: "No free problems left in this topic",
    given: "Already given ({n})",
    level: "Level",
    allLevels: "All levels",
    allLevelsShort: "All",
    find: "Problem number",
    notThere: "There is no No.\u00a0{n}",
    alreadyThere: "No.\u00a0{n} is already added",
    picked: "Picked problems",
    unpick: "Remove No. {n}",
    oldMark: "The mark is from earlier work",
    oldMarks: "The marks are from earlier work"
  },
  numberFacts: {
    onLesson: "At the lesson {when}, not marked yet",
    onLessonAhead: "At the lesson {when}",
    inOverdue: "Already in homework due {date}, overdue",
    inSent: "Already in homework due {date}, awaiting a check",
    inHomework: "Already in homework"
  },
  lesson: {
    noNumbers: "no problems yet",
    missing: "{n} without problems",
    pickFailed: "The AI selected no problems",
    pickFailedFor: ["The AI selected no problems · {n} student", "The AI selected no problems · {n} students"],
    pickFailedHint: "Open the lesson to see what went wrong and try again",
    ledBy: "led by {name}",
    ledByMore: "led by {name} and\u00a0{n}\u00a0more",
    ledByAll: "led by {names}",
    noLeader: "no leader",
    ledByDeveloper: "led by a developer"
  },
  math: {
    brokenFormula: "The formula is written with an error",
    brokenFormulaStudent: "The mistake is in the problem, not yours. Ask your teacher",
    brokenFormulaCalm: "The mistake is in the problem, not yours",
    noStatement: "No statement on the platform",
    noStatementStudent: "No statement yet, ask your teacher",
    noStatementCalm: "No statement yet"
  },
  deadline: {
    set: "Set the deadline",
    again: "Same as last time: {when}",
    none: "no deadline",
    done: "done",
    today: "today by {time}",
    tomorrow: "tomorrow by {time}",
    weekday: "due {weekday}",
    weekdays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    date: "due {date}",
    withTime: "{text}, {time}",
    overdueToday: "overdue today",
    overdue: "{days} overdue",
    dayForms: ["{n} day", "{n} days"]
  },
  schedule: {
    noneOwn: "You have no lessons ahead",
    homeworks: "homework: {n}",
    prevDay: "Previous day",
    nextDay: "Next day",
    reach: "Lessons are shown here from\u00a0{date}",
    legendOwnStudent: "your lesson",
    legendOpen: "open to all",
    legendDeadline: "homework due",
    legendOwnTeacher: "you lead",
    legendOthers: "others",
    ownManyStudent: "yours: {n}",
    ownManyTeacher: "you lead: {n}",
    until: "to {time}",
    dueBy: "by {time}"
  },
  lessonMove: {
    was: "Moved: it was {when}",
    byTeacher: "Moved by the teacher"
  },
  consents: {
    answered: "{n} of {total} answered",
    answeredOfAll: "{n} of {total} answered, {all} students in all"
  },
  legal: {
    sections: "Sections",
    accepted: "accepted {date}"
  },
  reminders: {
    lessonSoonBody: "{title}. You can enter from {time}"
  },
  a11y: {
    goBack: "Go back",
    loading: "Loading"
  }
};

export const common = { ru, en };
