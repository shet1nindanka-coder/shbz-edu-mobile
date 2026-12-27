// Mobile-only strings of the lesson whiteboard (docs/spec/95-sync-whiteboard.md §3.9). The site texts of the
// board stay in `dict.whiteboard` and `dict.apiCommon.whiteboard`; this file holds only what exists in the app:
// accessibility names of the canvas, the photo source sheet, the condition actions the app keeps (96 R29), the way back to
// the teacher, whose a line is, the number a frame is handed in as, and the Demo data switch. What only a student sees says
// «ты» (`you`, `watching`, `shared.student`, `others`, `submit`); the staff keep the site's words. The board area owns this file.
const ru = {
  a11y: {
    canvas: "Лист доски",
    page: "Страница {n} из {total}",
    // The «+N» circle after the avatars.
    morePeople: "Ещё {n} на доске"
  },
  // For a student in place of the site's «{name} — это вы», «Вы следите за участником…».
  you: "{name} — это ты",
  watching: "Ты смотришь: {name}",
  // The button on the sheet of a student who has moved the board himself.
  toTeacher: "К учителю",
  // Said once, as the board of a lesson is opened for the first time: everybody sees what is drawn «на пробу», and who is there stands under
  // «⋯». A consequence, not a hint. The staff hear it only before the lesson begins.
  shared: { student: "Доска общая: все видят, что ты пишешь", staff: "Доска общая: кто войдёт, увидит всё" },
  // Over the tools for a moment after a press: what it does, where the name of the tool alone does not tell; the others — `dict.whiteboard.tools`.
  toolHints: {
    laser: "Указка: след исчезнет сам",
    select: "Выбрать: нажать или обвести",
    hand: "Двигать лист"
  },
  // Without the internet, once something has been drawn: in place of the site's red «Нет связи с сервером — …» under the strip that
  // says the same.
  queued: "Отправим, когда появится связь",
  // At the head of «⋯»; the short one — in the title island of a wide tablet, spoken in full.
  openUntil: "Открыта до {time}, потом PDF в расписании",
  openUntilShort: "Открыта до {time}",
  menu: {
    clear: "Очистить страницу",
    // A student's list of the numbers of the lesson with their statements.
    myNumbers: "Мои номера",
    // The name of the button with the percent.
    fit: "{percent} %, показать всё"
  },
  // Under «Доска ещё не открыта». The site's line names a time without its day and says twice as much; it is a hint.
  opens: {
    today: "Откроется в {time}",
    later: "Откроется {time}"
  },
  photo: {
    // On the sheet, in the place of a picture that has not come.
    failed: "Фото не загрузилось"
  },
  conditions: {
    openPdf: "Открыть PDF",
    putImage: "Картинку на доску"
  },
  // A student's tool has met something of the others.
  others: {
    erase: "Стирать можно только своё",
    author: "Автор — {name}",
    foreign: "Это чужое: менять можно только своё"
  },
  // «Сдать»: which number the frame is of. {number} — «№ 010206».
  submit: {
    as: "Сдать как {number}?",
    accepted: "{number} уже принят",
    checking: "{number} уже проверяется",
    foreign: "{number} — не из твоих номеров",
    later: "{number} откроется после основных",
    choose: "Выбрать номер",
    // On the button while the server looks which number the frame is of: «Отправляю…» was read as «сдано», and then came the question (Кирилл).
    finding: "Ищем номер…",
    // In place of the site's «итог будет на вкладке «Занятие»»: here it is said on the board as well, whoever stays has not to go.
    done: "Сдано: {number}. Проверяется, итог появится и здесь",
    // After the number in the sheet «К какому номеру это решение?».
    row: { accepted: "уже принят", checking: "уже проверяется", foreign: "не из твоих номеров", later: "после основных" }
  },
  demo: {
    script: "Участник на доске"
  }
};

const en: typeof ru = {
  a11y: {
    canvas: "Board sheet",
    page: "Page {n} of {total}",
    morePeople: "{n} more on the board"
  },
  you: "{name} — that's you",
  watching: "You are watching {name}",
  toTeacher: "To the teacher",
  shared: { student: "The board is shared: everyone sees what you write", staff: "The board is shared: whoever comes in sees everything" },
  toolHints: {
    laser: "Pointer: the trace fades by itself",
    select: "Select: tap or draw a frame",
    hand: "Move the sheet"
  },
  queued: "Will be sent once you are back online",
  openUntil: "Open until {time}, then a PDF in the schedule",
  openUntilShort: "Open until {time}",
  menu: {
    clear: "Clear page",
    myNumbers: "My problems",
    fit: "{percent}%, show everything"
  },
  opens: {
    today: "Opens at {time}",
    later: "Opens on {time}"
  },
  photo: {
    failed: "Photo did not load"
  },
  conditions: {
    openPdf: "Open PDF",
    putImage: "Image to the board"
  },
  others: {
    erase: "You can only erase your own",
    author: "By {name}",
    foreign: "Not yours: you can only change your own"
  },
  submit: {
    as: "Submit as {number}?",
    accepted: "{number} is already accepted",
    checking: "{number} is already being checked",
    foreign: "{number} is not one of yours",
    later: "{number} opens after the main ones",
    choose: "Choose a problem",
    finding: "Finding the problem…",
    done: "Submitted: {number}. Checking, the result will appear here too",
    row: { accepted: "already accepted", checking: "being checked", foreign: "not one of yours", later: "after the main ones" }
  },
  demo: {
    script: "Participant on the board"
  }
};

export const board = { ru, en };
