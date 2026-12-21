// Доска занятия (/board/[lessonId], components/lesson-whiteboard.tsx) и кнопки входа на неё.
// Строки видят и учитель, и ученик — без обращения на «ты»/«вы», кроме кнопок ведущего.
export const whiteboardRu = {
  open: "Доска",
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
    closedNow: "Доска закрылась: она хранилась час после занятия.",
    offline: "Нет связи с сервером — правки отправятся, когда она вернётся."
  },
  tools: {
    select: "Выбрать",
    pen: "Перо",
    highlighter: "Маркер",
    eraser: "Ластик",
    hand: "Двигать",
    text: "Текст",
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
      shapes: "R — прямоугольник · O — эллипс · L — прямая · A — стрелка · T — текст · I — фото",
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
    edit: "Изменить",
    smaller: "Меньше",
    bigger: "Больше",
    delete: "Удалить",
    text: "Текст",
    image: "Картинка",
    hint: "Нажмите на текст или картинку, чтобы выбрать"
  },
  textDialog: {
    titleText: "Текст на доску",
    titleEdit: "Изменить текст",
    placeholder: "Текст",
    preview: "Как будет на доске",
    size: "Размер",
    color: "Цвет",
    cancel: "Отмена",
    done: "Готово"
  },
  conditions: {
    title: "Условие на доску",
    empty: "В наборе занятия пока нет номеров.",
    noCondition: "Условие не заполнено",
    noSource: "Нет ни условия текстом, ни PDF заданий темы",
    put: "На доску",
    putText: "Условие",
    fromPdf: "Страница из PDF",
    pdfTitle: "Страница из PDF заданий",
    // {number} — «№ 118».
    pdfTitleNumber: "{number}: страница из PDF заданий",
    pdfLoading: "Открываю PDF заданий темы…",
    // {page} — номер страницы.
    pdfFound: "{number} — на странице {page}. Можно пролистать, а после — обрезать до нужной задачи.",
    pdfNotFound: "{number} в тексте PDF не нашёлся — найдите страницу сами.",
    // {n} — страница, {total} — всего страниц.
    pdfPage: "{n} из {total}",
    pdfInsert: "Обрезать и вставить",
    pdfFailed: "Не получилось открыть PDF заданий темы.",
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
    closedNow: "The whiteboard has closed: it was kept for an hour after the lesson.",
    offline: "No connection to the server — changes will be sent once it is back."
  },
  tools: {
    select: "Select",
    pen: "Pen",
    highlighter: "Highlighter",
    eraser: "Eraser",
    hand: "Move",
    text: "Text",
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
      shapes: "R — rectangle · O — ellipse · L — line · A — arrow · T — text · I — photo",
      undo: "Ctrl+Z — undo · Ctrl+Shift+Z — redo",
      select: "Ctrl+A — select all · Ctrl+C / Ctrl+V — copy and paste · Ctrl+D — duplicate · Delete — delete",
      shift: "Shift — square, circle, straight angle; Shift-click adds to the selection",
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
    edit: "Edit",
    smaller: "Smaller",
    bigger: "Bigger",
    delete: "Delete",
    text: "Text",
    image: "Image",
    hint: "Tap a text or an image to select it"
  },
  textDialog: {
    titleText: "Text on the whiteboard",
    titleEdit: "Edit text",
    placeholder: "Text",
    preview: "How it will look",
    size: "Size",
    color: "Colour",
    cancel: "Cancel",
    done: "Done"
  },
  conditions: {
    title: "Problem on the whiteboard",
    empty: "The lesson set has no problems yet.",
    noCondition: "No problem text",
    noSource: "No problem text and no topic problem PDF",
    put: "Put on the whiteboard",
    putText: "Problem",
    fromPdf: "Page from PDF",
    pdfTitle: "Page from the problem PDF",
    pdfTitleNumber: "{number}: page from the problem PDF",
    pdfLoading: "Opening the topic's problem PDF…",
    pdfFound: "{number} is on page {page}. Flip through if needed, then crop to the problem.",
    pdfNotFound: "{number} wasn't found in the PDF text — find the page yourself.",
    pdfPage: "{n} of {total}",
    pdfInsert: "Crop and insert",
    pdfFailed: "Couldn't open the topic's problem PDF.",
    close: "Close"
  },
  errors: {
    imageUnreadable: "Couldn't open the image. Save it as JPEG or PNG and try again.",
    imageFailed: "The image didn't upload: {error}",
    saveFailed: "The change wasn't saved: {error}",
    generic: "Something went wrong. Please try again."
  }
};
