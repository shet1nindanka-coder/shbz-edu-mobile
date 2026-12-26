// Mobile-only strings of the student's homework and live-lesson screens (homework list, homework detail with
// photos and the AI check, the «Занятие» tab). Site texts stay in `dict.student.*`; the study screens (overview,
// theory, number, deadlines, info) keep their mobile strings in `./student.ts`.
//
// Three kinds of strings live here (docs/spec/09-data-i18n-math.md §3.5; the text diet of
// docs/design/glass-over-paper.md §1a): one-or-two-word replacements of the site's longer labels («Сдать
// фото» for «Сдать фото № 401»), texts the site does not have (countdowns, the photo preview sheet), and
// accessible names that keep for a screen reader what the eye no longer reads.
const ru = {
  list: {
    // The two halves of the list: what is still to do and what is closed.
    active: "Активные",
    done: "Выполненные",
    segmentsA11y: "Какие задания показать",
    doneEmpty: "Выполненных пока нет",
    rowA11y: "{title}. {caption}. Решено {done}",
    refreshFailed: "Не удалось обновить список. Показываем сохранённые данные.",
    // States said before the deadline of a row (glass-over-paper §1a): photos taken and forgotten; not opened yet.
    unsent: "фото не отправлено",
    isNew: "новое",
    // Under «ДЗ пока не выдавали»: what follows, and where a question can be asked.
    emptyNext: "ДЗ выдаст учитель. Под каждым номером можно написать ему вопрос"
  },
  homework: {
    // The page title until the homework is read.
    titleLoading: "Домашнее задание",
    refreshFailed: "Не удалось обновить ДЗ. Показываем сохранённые данные.",
    // A mark belongs to the number, not to the homework: a new homework may be red or even done before it is opened.
    oldMarks: "Отметки — с прошлых работ по этим номерам",
    // «Повторить» of a refused note save: every card of the list has its own, so it names the number.
    noteRetryA11y: "Повторить сохранение вопроса к № {number}"
  },
  photos: {
    // The title of the photo card: the shots are of the whole homework, whichever number is open above them.
    titleAll: "Фото ко всему ДЗ",
    titleOne: "Фото решения",
    // The counter, from 80 % of the limit on, and what to do at the limit.
    counter: "{count} из {max}",
    limit: "За один раз — до {max} фото. Сдай эти, потом добавишь ещё",
    // Over the photos a running check has already taken.
    sentAt: "Отправлены в {time}",
    // replaces `dict.student.photos.successTitle` («Файлы добавлены»)
    added: "Фото добавлены",
    counterA11y: "Прикреплено фото: {count} из {max}",
    uploadProgressA11y: "Загрузка фото: {percent}%",
    // the picker ignored the selection limit (web, some Android pickers); the site refuses the whole batch
    // with `apiStudent.homeworkSubmissions.photoLimit`, here the photos that fit are kept
    tooMany: "Выбрано {picked} фото, добавить удалось только {added} — больше не помещается."
  },
  check: {
    // replaces `dict.student.check.pollBroken` / `dict.student.lessonView.pollBroken` («Обновите страницу»)
    pollBroken: "Статус проверки не обновляется: нет связи с сервером.",
    // The one button of the homework once photos are attached (`lesson.submit` before that).
    submit: "Сдать на проверку",
    // Spoken when the hand-in was accepted; `leave` is the line under the button while the check runs.
    sent: "Отправлено",
    leave: "Можно уйти: результат придёт в уведомления",
    // The one line over the numbers when a check has ended: «Верно: 204 · Перерешать: 207 · Проверит учитель: 211».
    correct: "Верно: {numbers}",
    redo: "Перерешать: {numbers}",
    teacher: "Проверит учитель: {numbers}",
    more: "ещё {n}",
    notFound: "№ {number} на фото не нашли",
    // The verdict on the card of its number; the one of `UNCERTAIN` is the site's «Проверит учитель».
    verdictCorrect: "Автопроверка: верно",
    verdictCorrectLater: "Автопроверка: верно, но не с первого раза",
    verdictRedo: "Автопроверка: перерешай",
    answerExpandA11y: "Показать ответ полностью: {answer}",
    answerCollapseA11y: "Свернуть ответ: {answer}"
  },
  lesson: {
    startsIn: "через {time}",
    startsSoon: "Занятие начинается…",
    // How the lesson begins, on the tab that waits for it: nothing has to be pressed.
    entry: "Занятие откроется здесь само, в {time}",
    // spoken name of the strip of tiles; a tablet prints it as «1/3»
    closedOf: "Закрыто {closed} из {total}",
    // title of the tablet panel that lists every number of the lesson
    plan: "План занятия",
    // «Идёт до 17:35 · ещё 59 мин»: the time left of the whole lesson; its figure is the site's «{n} мин»
    // (`dict.planner.common.minutesShort`), the whole phrase is for a screen reader
    left: "ещё {time}",
    lessThanMinuteShort: "< 1 мин",
    remainingMinuteForms: ["Осталась {n} минута", "Осталось {n} минуты", "Осталось {n} минут"],
    remainingLessThanMinute: "Осталось меньше минуты",
    // replaces `dict.student.lessonView.noItems` («обновите страницу»)
    noItems: "Набор ещё не готов",
    // replace `dict.student.lessonView.submit` / `resubmit` («Сдать фото № 401»): the card is of one number
    submit: "Сдать фото",
    resubmit: "Пересдать",
    // … with shots of this number that were taken and not sent yet
    submitKept: "Сдать фото · {n}",
    // The outcome of a number where the site's one word leaves a question: `results.PARTIAL` is «С ошибками», and under it
    // stood «Верно.»
    partial: "Засчитано, но не с первого раза или с недочётами",
    // Under «Проверит учитель», in place of the site's «Покажи его учителю»: nothing is left for the student to do
    withTeacher: "Фото не разобрали. Решение у учителя, он проверит",
    itemA11y: "{index}. № {number}",
    // Spoken when the check of a photo sent from this screen ends: «№ 010208: Перерешай. Ошибка …»
    outcomeA11y: "№ {number}: {outcome}",
    refreshFailed: "Не удалось обновить занятие. Показываем сохранённые данные."
  },
  preview: {
    // the title is the site's `dict.student.lessonView.camera.title` («Решение № {number}»)
    send: "Отправить"
  }
};

const en: typeof ru = {
  list: {
    active: "Active",
    done: "Closed",
    segmentsA11y: "Which homework to show",
    doneEmpty: "Nothing closed yet",
    rowA11y: "{title}. {caption}. Solved {done}",
    refreshFailed: "Could not refresh the list. Showing saved data.",
    unsent: "photo not sent",
    isNew: "new",
    emptyNext: "Your teacher sets the homework. Under every problem you can write a question"
  },
  homework: {
    titleLoading: "Homework assignment",
    refreshFailed: "Could not refresh the homework. Showing saved data.",
    oldMarks: "The marks come from earlier work on these problems",
    noteRetryA11y: "Retry saving the question for No. {number}"
  },
  photos: {
    titleAll: "Photos for the whole homework",
    titleOne: "Solution photo",
    counter: "{count} of {max}",
    limit: "Up to {max} photos at a time. Hand these in, then add more",
    sentAt: "Sent at {time}",
    added: "Photos added",
    counterA11y: "Photos attached: {count} of {max}",
    uploadProgressA11y: "Uploading photos: {percent}%",
    tooMany: "You chose {picked} photos; only {added} could be added — there is no room for more."
  },
  check: {
    pollBroken: "The check status is not updating: no connection to the server.",
    submit: "Hand in for checking",
    sent: "Sent",
    leave: "You can leave: the result will come to the bell",
    correct: "Correct: {numbers}",
    redo: "Redo: {numbers}",
    teacher: "Teacher will check: {numbers}",
    more: "{n} more",
    notFound: "No. {number} was not found in the photos",
    verdictCorrect: "Auto-check: correct",
    verdictCorrectLater: "Auto-check: correct, but not on the first try",
    verdictRedo: "Auto-check: solve again",
    answerExpandA11y: "Show the full answer: {answer}",
    answerCollapseA11y: "Collapse the answer: {answer}"
  },
  lesson: {
    startsIn: "in {time}",
    startsSoon: "The lesson is starting…",
    entry: "The lesson opens here by itself at {time}",
    closedOf: "{closed} of {total} closed",
    plan: "Lesson plan",
    left: "{time} left",
    lessThanMinuteShort: "< 1 min",
    remainingMinuteForms: ["{n} minute left", "{n} minutes left"],
    remainingLessThanMinute: "Less than a minute left",
    noItems: "The set is not ready yet",
    submit: "Submit photo",
    resubmit: "Resubmit",
    submitKept: "Submit photo · {n}",
    partial: "Counted, but not on the first try or with flaws",
    withTeacher: "The photo was unclear. The teacher has it and will check",
    itemA11y: "{index}. No. {number}",
    outcomeA11y: "No. {number}: {outcome}",
    refreshFailed: "Could not refresh the lesson. Showing saved data."
  },
  preview: {
    send: "Send"
  }
};

export const studentWork = { ru, en };
