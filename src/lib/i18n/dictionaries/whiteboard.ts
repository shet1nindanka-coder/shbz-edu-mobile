// Доска занятия (/board/[lessonId], components/lesson-whiteboard.tsx) и кнопки входа на неё.
// Строки видят и учитель, и ученик — без обращения на «ты»/«вы», кроме кнопок ведущего.
export const whiteboardRu = {
  open: "Доска",
  /** PDF доски после занятия (хранится 7 дней, решение владельца 18.12.2026). */
  pdf: "PDF доски",
  pdfUntil: "PDF доски хранится до {date}",
  kicker: "Доска занятия",
  back: "К занятию",
  upcomingTitle: "Доска ещё не открыта",
  // {time} — когда откроется (за 30 минут до начала).
  upcoming: "Доска откроется в {time} — за 30 минут до начала занятия. Страница обновится сама.",
  closedTitle: "Доска закрыта",
  closed: "Доска хранится час после занятия, потом удаляется вместе со всем, что на ней было.",
  unscheduledTitle: "У занятия нет времени",
  unscheduled: "Доска появится, когда занятию назначат время.",
  // {time} — когда доска удалится.
  keptUntil: "Хранится до {time}",
  status: {
    live: "Онлайн",
    connecting: "Подключение…",
    offline: "Нет связи"
  },
  banners: {
    locked: "Ведущий выключил рисование для учеников — можно смотреть и листать страницы.",
    // Почему доска закрылась у того, кто на ней (WhiteboardCloseReason).
    closed: {
      expired: "Доска закрылась: она хранилась час после занятия.",
      cancelled: "Занятие отменено — доски больше нет.",
      noAccess: "Доска недоступна: занятие отменено или доступ к нему закрыт."
    },
    offline: "Нет связи с сервером — правки отправятся, когда она вернётся.",
    snapshotFailed: "Не удалось загрузить доску — повторяем."
  },
  tools: {
    select: "Выбрать",
    pen: "Перо",
    highlighter: "Маркер",
    eraser: "Ластик",
    hand: "Двигать",
    image: "Фото",
    condition: "Условие",
    laser: "Указка",
    shapes: "Фигуры"
  },
  shapes: {
    rect: "Прямоугольник",
    ellipse: "Эллипс",
    diamond: "Ромб",
    triangle: "Треугольник",
    line: "Прямая",
    arrow: "Стрелка"
  },
  // {n} — сколько элементов выбрано.
  selected: "Выбрано: {n}",
  duplicate: "Дублировать",
  follow: {
    on: "Слежу за учителем",
    off: "Следить за учителем",
    hint: "Доска показывает то же, что видит учитель. Сдвинете доску сами — слежение выключится.",
    // {name} — участник доски.
    user: "Следить за участником ({name}): доска покажет ту же часть",
    self: "{name} — это вы",
    watching: "Вы следите за участником: {name}",
    stop: "Перестать следить"
  },
  menu: "Ещё",
  // {names} — кто сейчас на доске.
  online: "На доске: {names}",
  help: {
    title: "Горячие клавиши",
    close: "Закрыть",
    keys: {
      tools: "V — выбрать · H — двигать · P — перо · M — маркер · E — ластик · K — указка",
      shapes: "R — прямоугольник · O — эллипс · L — прямая · A — стрелка · I — фото",
      undo: "Ctrl+Z — отменить · Ctrl+Shift+Z — вернуть",
      select: "Ctrl+A — выбрать всё · Ctrl+C / Ctrl+V — копировать и вставить · Ctrl+D — дублировать · Delete — удалить",
      shift: "Shift — квадрат, круг, ровный угол; с Shift клик добавляет к выбору",
      follow: "Нажмите на кружок участника вверху — доска покажет ту же часть, что на его экране",
      move: "Пробел + мышь или два пальца — двигать доску · Ctrl + колесо или щипок — масштаб",
      marquee: "«Выбрать»: протяните рамку по пустому месту — выберется всё, что она задела; тяните за уголок — крупнее или мельче"
    }
  },
  actions: {
    undo: "Отменить",
    redo: "Вернуть",
    fit: "Показать всё",
    zoomIn: "Крупнее",
    zoomOut: "Мельче",
    grid: "Клетка",
    // {n} — номер страницы, {total} — всего страниц.
    page: "{n} / {total}",
    pageLabel: "Страница {n} из {total}",
    prevPage: "Предыдущая страница",
    nextPage: "Следующая страница",
    addPage: "Новая страница",
    // {n} — сколько страниц можно.
    pagesLimit: "Страниц не больше {n}",
    studentsDraw: "Ученики рисуют",
    studentsWatch: "Ученики смотрят",
    lockStudents: "Запретить ученикам рисовать",
    allowStudents: "Разрешить ученикам рисовать",
    clearPage: "Очистить",
    clearTitle: "Очистить страницу {n}?",
    clearDescription: "Всё на странице исчезнет у всех участников. Вернуть можно кнопкой «Отменить».",
    clearConfirm: "Очистить"
  },
  colorNames: {
    black: "чёрный",
    blue: "синий",
    red: "красный",
    green: "зелёный",
    orange: "оранжевый",
    purple: "фиолетовый",
    yellow: "жёлтый",
    lime: "салатовый",
    pink: "розовый",
    sky: "голубой"
  },
  // {name} — название цвета.
  color: "Цвет: {name}",
  // {n} — толщина линии.
  width: "Толщина {n}",
  selection: {
    smaller: "Меньше",
    bigger: "Больше",
    delete: "Удалить"
  },
  /** Сдача решения с доски — только ученику, на «ты» (решение владельца 19.12.2026). */
  submit: {
    tool: "Сдать решение",
    toolHint: "Сдать решение: обведи его рамкой",
    // Строкой над инструментами: на касании всплывающей подписи не видно.
    frameHint: "Обведи решение рамкой",
    confirm: "Сдать обведённое?",
    send: "Сдать",
    sending: "Отправляю…",
    // {number} — «№ 112».
    done: "Решение сдано: {number}. Идёт проверка — итог будет на вкладке «Занятие».",
    // Дневной лимит ИИ кончился: проверки не будет, решение посмотрит учитель.
    doneUnchecked: "Решение сдано: {number}. Его посмотрит учитель.",
    chooseTitle: "К какому номеру это решение?",
    chooseHint: "Номер не получилось определить сам — выбери его.",
    extra: "доп.",
    cancel: "Отмена",
    // {error} — причина от сервера.
    failed: "Решение не отправилось: {error}"
  },
  conditions: {
    title: "Условие на доску",
    empty: "В наборе занятия пока нет номеров.",
    noCondition: "Условие не заполнено",
    putText: "Условие",
    close: "Закрыть"
  },
  errors: {
    imageUnreadable: "Не получилось открыть картинку. Сохраните её как JPEG или PNG и попробуйте снова.",
    // {error} — причина от сервера.
    imageFailed: "Картинка не загрузилась: {error}",
    saveFailed: "Правка не сохранилась: {error}",
    generic: "Не получилось. Попробуйте ещё раз."
  }
};

export const whiteboardEn: typeof whiteboardRu = {
  open: "Whiteboard",
  pdf: "Whiteboard PDF",
  pdfUntil: "The whiteboard PDF is kept until {date}",
  kicker: "Lesson whiteboard",
  back: "Back to the lesson",
  upcomingTitle: "The whiteboard isn't open yet",
  upcoming: "The whiteboard opens at {time}, 30 minutes before the lesson. This page will refresh by itself.",
  closedTitle: "The whiteboard is closed",
  closed: "The whiteboard is kept for an hour after the lesson and is then deleted with everything on it.",
  unscheduledTitle: "The lesson has no time yet",
  unscheduled: "The whiteboard appears once the lesson is scheduled.",
  keptUntil: "Kept until {time}",
  status: {
    live: "Online",
    connecting: "Connecting…",
    offline: "Offline"
  },
  banners: {
    locked: "The teacher has turned off drawing for students — you can still watch and flip pages.",
    closed: {
      expired: "The whiteboard has closed: it was kept for an hour after the lesson.",
      cancelled: "The lesson was cancelled — the whiteboard is gone.",
      noAccess: "The whiteboard isn't available: the lesson was cancelled or you no longer have access to it."
    },
    offline: "No connection to the server — changes will be sent once it is back.",
    snapshotFailed: "Couldn't load the whiteboard — trying again."
  },
  tools: {
    select: "Select",
    pen: "Pen",
    highlighter: "Highlighter",
    eraser: "Eraser",
    hand: "Move",
    image: "Photo",
    condition: "Problem",
    laser: "Laser",
    shapes: "Shapes"
  },
  shapes: {
    rect: "Rectangle",
    ellipse: "Ellipse",
    diamond: "Diamond",
    triangle: "Triangle",
    line: "Line",
    arrow: "Arrow"
  },
  selected: "Selected: {n}",
  duplicate: "Duplicate",
  follow: {
    on: "Following the teacher",
    off: "Follow the teacher",
    hint: "The whiteboard shows what the teacher sees. Move it yourself and following stops.",
    user: "Follow {name}: the whiteboard shows what they see",
    self: "{name} — that's you",
    watching: "Viewing as {name}",
    stop: "Stop following"
  },
  menu: "More",
  online: "On the whiteboard: {names}",
  help: {
    title: "Keyboard shortcuts",
    close: "Close",
    keys: {
      tools: "V — select · H — move · P — pen · M — highlighter · E — eraser · K — laser",
      shapes: "R — rectangle · O — ellipse · L — line · A — arrow · I — photo",
      undo: "Ctrl+Z — undo · Ctrl+Shift+Z — redo",
      select: "Ctrl+A — select all · Ctrl+C / Ctrl+V — copy and paste · Ctrl+D — duplicate · Delete — delete",
      shift: "Shift — square, circle, 45° steps; Shift-click adds to the selection",
      follow: "Click a participant's circle at the top to see what they see",
      move: "Space + mouse or two fingers — move the whiteboard · Ctrl + wheel or pinch — zoom",
      marquee: "Select: drag a frame over an empty spot to pick everything it touches; drag the corner to resize"
    }
  },
  actions: {
    undo: "Undo",
    redo: "Redo",
    fit: "Show everything",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    grid: "Grid",
    page: "{n} / {total}",
    pageLabel: "Page {n} of {total}",
    prevPage: "Previous page",
    nextPage: "Next page",
    addPage: "New page",
    pagesLimit: "No more than {n} pages",
    studentsDraw: "Students draw",
    studentsWatch: "Students watch",
    lockStudents: "Stop students drawing",
    allowStudents: "Let students draw",
    clearPage: "Clear",
    clearTitle: "Clear page {n}?",
    clearDescription: "Everything on the page disappears for all participants. Undo brings it back.",
    clearConfirm: "Clear"
  },
  colorNames: {
    black: "black",
    blue: "blue",
    red: "red",
    green: "green",
    orange: "orange",
    purple: "purple",
    yellow: "yellow",
    lime: "light green",
    pink: "pink",
    sky: "light blue"
  },
  color: "Colour: {name}",
  width: "Thickness {n}",
  selection: {
    smaller: "Smaller",
    bigger: "Bigger",
    delete: "Delete"
  },
  submit: {
    tool: "Submit solution",
    toolHint: "Submit a solution: draw a frame around it",
    frameHint: "Draw a frame around your solution",
    confirm: "Submit the framed part?",
    send: "Submit",
    sending: "Sending…",
    done: "Solution submitted: {number}. It's being checked — the result will be on the Lesson tab.",
    doneUnchecked: "Solution submitted: {number}. Your teacher will look at it.",
    chooseTitle: "Which problem is this solution for?",
    chooseHint: "We couldn't tell the problem automatically — pick it yourself.",
    extra: "extra",
    cancel: "Cancel",
    failed: "The solution wasn't sent: {error}"
  },
  conditions: {
    title: "Add a problem to the whiteboard",
    empty: "The lesson set has no problems yet.",
    noCondition: "No problem text",
    putText: "Problem",
    close: "Close"
  },
  errors: {
    imageUnreadable: "Couldn't open the image. Save it as JPEG or PNG and try again.",
    imageFailed: "The image didn't upload: {error}",
    saveFailed: "The change wasn't saved: {error}",
    generic: "Something went wrong. Please try again."
  }
};
