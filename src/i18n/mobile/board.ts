// Mobile-only strings of the lesson whiteboard (docs/spec/95-sync-whiteboard.md §3.9). The site texts of the
// board stay in `dict.whiteboard` and `dict.apiCommon.whiteboard`; this file holds only what exists in the app:
// what is said once as the board opens, the photo source sheet, the condition actions the app keeps (96 R29), what was not
// done without an answer, whose a line is, the number a frame is handed in as, and the Demo data switch. What only a student sees says
// «ты» (`you`, `watching`, `shared.student`, `others`, `submit`); the staff keep the site's words. The board area owns this file.
const ru = {
  a11y: {
    // The «+N» circle after the avatars.
    morePeople: "Ещё {n} на доске"
  },
  // For a student in place of the site's «{name} — это вы», «Вы следите за участником…».
  you: "{name} — это ты",
  watching: "Ты смотришь: {name}",
  // Said once, as the board of a lesson is opened for the first time: everybody sees what is drawn «на пробу», and who is there stands under
  // «⋯». A consequence, not a hint. The staff hear it only before the lesson begins.
  // «Доска общая» is gone: «Общий лист» is the name of one sheet, and with a sheet of his own it read as «mine is not seen» (101 R9).
  shared: { student: "Все видят, что ты пишешь", staff: "Кто войдёт, увидит всё" },
  // Over the tools for a moment after a press: what it does, where the name of the tool alone does not tell; the others — `dict.whiteboard.tools`.
  toolHints: {
    laser: "Указка: след исчезнет сам",
    select: "Выбрать: нажать или обвести",
    hand: "Двигать лист"
  },
  // Without the internet, once something has been drawn: in place of the site's red «Нет связи с сервером — …» under the strip that
  // says the same.
  queued: "Отправим, когда появится связь",
  menu: {
    clear: "Очистить лист",
    // A student's list of the numbers of the lesson with their statements.
    myNumbers: "Мои номера",
    // On a tall phone the whole sheet is as wide as the window: in place of «Лист целиком», which would do nothing.
    wholeAlready: "Лист уже виден целиком"
  },
  // A request that got no answer: what has not been done. In each case it may have been, and only the answer was lost.
  notDone: {
    addPage: "Новый лист не добавлен",
    call: "Ученики не позваны",
    handIn: "Решение не отправилось"
  },
  // Under «Доска ещё не открыта». The site's line names a time without its day and says twice as much; it is a hint.
  opens: {
    today: "Откроется в {time}",
    later: "Откроется {time}"
  },
  photo: {
    // On the sheet, in the place of a picture that has not come.
    failed: "Фото не загрузилось",
    // The teacher has switched drawing off while the camera was open; that he has, the banner says.
    held: "Фото встанет на лист, когда рисование включат"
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
    morePeople: "{n} more on the board"
  },
  you: "{name} — that's you",
  watching: "You are watching {name}",
  shared: { student: "Everyone sees what you write", staff: "Whoever comes in sees everything" },
  toolHints: {
    laser: "Pointer: the trace fades by itself",
    select: "Select: tap or draw a frame",
    hand: "Move the sheet"
  },
  queued: "Will be sent once you are back online",
  menu: {
    clear: "Clear sheet",
    myNumbers: "My problems",
    wholeAlready: "The whole sheet is in view"
  },
  notDone: {
    addPage: "The sheet was not added",
    call: "The students were not called",
    handIn: "The solution wasn't sent"
  },
  opens: {
    today: "Opens at {time}",
    later: "Opens on {time}"
  },
  photo: {
    failed: "Photo did not load",
    held: "The photo goes on the sheet once drawing is on again"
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
