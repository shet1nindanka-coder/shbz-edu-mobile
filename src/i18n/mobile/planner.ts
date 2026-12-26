// Mobile-only strings of the planner area (lessons, lesson board, homework drafts).
// Site texts stay in `dict.planner.*`.
const ru = {
  lessonBoard: {
    // the button of the notice «PDF сейчас не собрать»: the HTML handout is handed to the system, which prints it or
    // saves it as a PDF (the site has no «Для печати» action any more, owner 27.11.2026)
    print: "Версия для печати",
    // the dialog's confirm button: «Завершить занятие» does not fit half of a phone dialog, and the title
    // above it already names the lesson
    finishConfirm: "Завершить",
    // the one hint of an unscheduled lesson's board (`dict.planner.lessonBoard.noTime`, cut to a line)
    noTime: "Без времени занятие не начнётся",
    // `dict.schedule.board.joinRequestsTitle` without its count, which is only spoken
    joinRequests: "Просятся на занятие",
    bankLoading: "Загружаем банк номеров…",
    bankFailed: "Не удалось загрузить банк номеров.",
    // names of a row's controls out of context (explore by touch, the rotor): every row has the same ones
    resultGroupAria: "Итог занятия, {number}",
    resultOptionAria: "{result}, {number}",
    historyAria: "История статуса, {number}",
    attendanceFailed: "Не удалось сохранить посещаемость.",
    // the «−» / «+» of «Сколько номеров добавить» in the AI pick sheet
    addCountDecrease: "На один меньше",
    addCountIncrease: "На один больше",
    // the three modes of that sheet on a phone: the full names (still spoken) were cut to «Добавить к наб…»
    aiModeShort: { append: "Добавить", edit: "Изменить", replace: "Заменить" }
  },
  lessonsList: {
    // the header button; its full name («Составить занятие») is the site's and stays the spoken one
    compose: "Составить",
    empty: "Занятий пока нет",
    openLesson: "Открыть занятие «{title}»",
    // names of the figures in the tablet panel of the selected lesson
    selecting: "Подбор",
    errors: "Ошибки"
  },
  lessonNew: {
    // replaces `dict.planner.lessonCreateForm.titlePlaceholder` in a one-line field: the site's
    // «Необязательно. Иначе: Математика, суббота 18:00» is cut on a phone before its example auto-title
    titlePlaceholder: "Иначе: Математика, суббота 18:00",
    noStudents: "Учеников пока нет",
    durationDecrease: "Уменьшить на 5 минут",
    durationIncrease: "Увеличить на 5 минут"
  },
  handout: {
    title: "Раздатка",
    answersTitle: "Ответы",
    failed: "Не удалось подготовить раздатку. Попробуйте ещё раз.",
    // replaces `dict.apiPlanner.lessons.pdfRendererFallback` (Ctrl+P is an instruction for a browser)
    rendererUnavailable:
      "PDF сейчас не собрать: рендерер на сервере недоступен. Откройте версию для печати и сохраните её как PDF."
  },
  draftNew: {
    // `dict.planner.homeworkPlans.new.forStudent` as long as the search field of a phone: the site's text («… ученика», “Who
    // the homework is for — student name or login”) is cut in the middle of a word there and stays the spoken one
    forStudent: "Кому ДЗ — имя или логин"
  },
  drafts: {
    openDraft: "Открыть черновик «{title}»"
  },
  draftBoard: {
    actions: "Действия с черновиком",
    // the last row of a student's sheet, whose title is his name (on the site the name itself is the link)
    studentCard: "Карточка ученика"
  },
  schedule: {
    capacityDecrease: "Меньше мест",
    capacityIncrease: "Больше мест",
    // the right element of a row: places taken of the capacity, «3/10»; said in words by the site's `card.seats`
    seatsShort: "{taken}/{capacity}",
    // the second panel of a tablet when every lesson ahead is in the picked day beside it (98 R29)
    nothingElse: "Других занятий впереди нет."
  }
};

const en: typeof ru = {
  lessonBoard: {
    print: "Print version",
    finishConfirm: "Finish",
    noTime: "A lesson without a time never starts",
    joinRequests: "Asking to join",
    bankLoading: "Loading the problem bank…",
    bankFailed: "Could not load the problem bank.",
    resultGroupAria: "Lesson result, {number}",
    resultOptionAria: "{result}, {number}",
    historyAria: "Status history, {number}",
    attendanceFailed: "Could not save attendance.",
    addCountDecrease: "One fewer",
    addCountIncrease: "One more",
    aiModeShort: { append: "Add", edit: "Change", replace: "Replace" }
  },
  lessonsList: {
    compose: "Compose",
    empty: "No lessons yet",
    openLesson: "Open lesson “{title}”",
    selecting: "Selection",
    errors: "Errors"
  },
  lessonNew: {
    titlePlaceholder: "Otherwise: Maths, Saturday 18:00",
    noStudents: "No students yet",
    durationDecrease: "Decrease by 5 minutes",
    durationIncrease: "Increase by 5 minutes"
  },
  handout: {
    title: "Handout",
    answersTitle: "Answers",
    failed: "Could not prepare the handout. Please try again.",
    rendererUnavailable:
      "The PDF cannot be built right now: the server renderer is unavailable. Open the print version and save it as a PDF."
  },
  draftNew: {
    forStudent: "Homework for — name or login"
  },
  drafts: {
    openDraft: "Open draft “{title}”"
  },
  draftBoard: {
    actions: "Draft actions",
    studentCard: "Student card"
  },
  schedule: {
    capacityDecrease: "Fewer places",
    capacityIncrease: "More places",
    seatsShort: "{taken}/{capacity}",
    nothingElse: "No other lessons ahead."
  }
};

export const planner = { ru, en };
