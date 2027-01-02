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
    // States said before the deadline of a row (glass-over-paper §1a): photos taken and forgotten; not opened yet; the
    // teacher has changed the set of numbers or the deadline.
    // `unsent` is of a photo not handed in, on the server or still on the phone; `checked` — a check has ended, and he has not seen it.
    unsent: "фото не сдано",
    // … of a homework the teacher has already: the word over it would say that nothing of it is handed in. On its page, too.
    unsentMore: "не все фото сданы",
    // … and of a large one of which the teacher has a part: more numbers are open than those sheets can hold (102 · 9.13). On its page under the bar, too.
    partSentForms: ["{n} фото у учителя", "{n} фото у учителя", "{n} фото у учителя"],
    // Not «проверено»: it goes after one look, and the row read as if it had been un-checked (Кирилл, round 9).
    checked: "новый результат",
    // … and has left a red number in it: stays while there is one.
    redo: "перерешать",
    // Before the red «просрочено 9 дней» of a homework that has no other word: it is taken all the same.
    stillOpen: "можно сдать",
    // … some numbers of which are counted already: one nobody had touched had the same word.
    stillOpenPart: "можно досдать",
    // Nothing is left but a number whose statement has the mistake: not his move.
    broken: "ошибка в условии",
    isNew: "новое",
    changed: "изменено",
    // No homework has ever been given: what will be here, over the button that leads to the teacher.
    empty: "Здесь будет ДЗ от учителя"
  },
  homework: {
    // The page title until the homework is read.
    titleLoading: "Домашнее задание",
    refreshFailed: "Не удалось обновить ДЗ. Показываем сохранённые данные.",
    // A mark belongs to the number, not to the homework: red tiles over photos nobody has answered yet read as the verdict on them (Полина, round 8).
    // On the page, on their way, being checked or with the teacher — one sentence; until a photo is there, `common.numbers.oldMarks`.
    oldMarksSent: "Отметки прежние",
    // Under «Сдано, ждёт проверки» of a homework of more than six numbers: how many the teacher has not marked.
    unmarkedOf: "без отметки: {n} из {total}",
    // Under the photos nobody has looked at, when he has switched the AI off himself: it starts the check of them at once, which the site's «Включить
    // проверку нейросетью» does not say. No figure: a check takes ten, and how many that is for him nobody knows while it is off.
    turnOn: "Включить и проверить нейросетью",
    // The site's `overdueStillOpen` in half the words (102 · 10.8): that the deadline has passed stands over it in red. A consequence, so never a hint.
    overdue: "Ещё можно сдать, учитель увидит, что позже",
    // Under the bar, one of the three: what the teacher has changed («добавлен № 121; убран № 010205»), a homework whose every
    // number was solved before anything was handed in, the numbers counted with mistakes.
    changed: "Учитель изменил ДЗ: {changes}",
    changedDeadline: "Учитель изменил срок",
    solvedBefore: "Сдавать ничего не нужно",
    withMistakes: "засчитано с ошибками: {n}",
    // The title of the sheet of the theory when the topic of the number on the card has no file: under it stand the files of the others.
    noTheoryForTopic: "По теме «{topic}» теории нет",
    // «Повторить» of a refused note save: every card of the list has its own, so it names the number.
    noteRetryA11y: "Повторить сохранение вопроса к № {number}",
    // The row that opens the field of the question under a statement.
    askTeacher: "Спросить учителя",
    // Where the answer goes: on the card of a number that is not solved, here and on a lesson. The second one — a homework of several.
    notebook: "Реши в тетради и сфотографируй",
    notebookOneByOne: "Реши в тетради и сфотографируй, можно по одному номеру"
  },
  photos: {
    // The title of the photo card: the shots are of the whole homework, whichever number is open above them.
    titleAll: "Фото ко всему ДЗ",
    titleOne: "Фото решения",
    // The counter, from six photos on, and what to do at the limit. Without a place left it stands on the button itself.
    counter: "{count} из {max}",
    limit: "За один раз — до {max} фото. Сдай эти, потом добавишь ещё",
    // One vocabulary: a photo is «загружено» when the server has it, «сдано» when a check has taken it.
    // Over the photos a running check has already taken, and over the ones that go with the next hand-in.
    sentAt: "Сдано в {time}",
    notHandedIn: "Ещё не сдано",
    // Under a photo of a hand-in, opened: he looks for the bin there. Not «отметки хуже не станут»: a wrong sheet may turn a number red.
    // Two sentences: on a small phone the line breaks between them (`keepTogether` of the second one).
    sentNote: "Сданное не убрать. {next}",
    sentNoteNext: "Если фото не то, сдай нужное следом",
    // Photos on the phone alone: a quiet line over them and its link, or the title of a refusal.
    notUploadedForms: ["{n} фото не загружено", "{n} фото не загружены", "{n} фото не загружено"],
    upload: "Загрузить",
    notRemoved: "Фото не убрано",
    // The title of the crop window: what the photo is for, in place of «Обрезка фото».
    cropHomework: "Фото: {title}",
    cropNumber: "Фото к № {n}",
    // The fold of the batches that were checked, in place of the site's «Уже отправлены на проверку · {n}»: it sounded like «still
    // being checked». `handedInAt` — the title of the viewer, open over one batch.
    handedIn: "Сданные фото ({n})",
    // … while the homework is open: what goes next is newer, and the name of the fold does not change with the press that hands it in.
    handedInBefore: "Сдано раньше ({n})",
    handedInAt: "Сдано {date}",
    // … of photos that may have been attached while the AI was on and have gone to the teacher because it was switched off. Not «Приложено»: of a day
    // before the last switch nobody knows whether he had handed them in, and of ones he had it was not true (Полина, round 10).
    attachedAt: "Фото {date}",
    // Over a batch in the fold, in place of the site's «Проверены · отправлены {date}»: the words that stood over the same photos before the check.
    batchChecked: "Сдано {date} · проверено",
    batchFailed: "Сдано {date} · проверка не удалась",
    // The server has skipped files that are attached already.
    alreadyThere: "Такое фото уже есть в этом ДЗ",
    alreadyThereForms: ["{n} фото уже есть в этом ДЗ", "{n} фото уже есть в этом ДЗ", "{n} фото уже есть в этом ДЗ"],
    // The question before an attached photo is taken off; the site's asks about a file by a name the student has never seen.
    removeOne: "Убрать это фото?",
    removeOf: "Убрать фото {index} из {total}?",
    removeNote: "Вернуть его не получится",
    // … of one the teacher has; the first one — when it is the only one he has not looked at.
    removeSentLast: "Учитель его уже видит. Без него ДЗ снова будет не сдано",
    removeSent: "Учитель его уже видит. Вернуть не получится",
    remove: "Убрать",
    removing: "Убираем…",
    // Spoken when they have been attached (`dict.student.photos.successTitle` is «Файлы добавлены»)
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
    // The one button of the homework once photos are attached (`lesson.submit` before that): how many go with it. While they are
    // on their way it says how far they are.
    submitForms: ["Сдать на проверку · {n} фото", "Сдать на проверку · {n} фото", "Сдать на проверку · {n} фото"],
    uploading: "Загружаем… {percent}%",
    // Over work that is with the teacher, in place of the site's «Проверить решение»: who will.
    startAi: "Проверить нейросетью",
    // Over the button until it has come through.
    failed: "ДЗ не сдано, фото на месте",
    // … when the server would not take one of them (a damaged file): it is named over the photos.
    failedRejected: "ДЗ не сдано: подошли не все фото",
    // … because there were too many hand-ins within the hour, in place of the server's «Слишком много запросов. Подождите…»: of what, and what helps. Until
    // when stands under the button. The second one — a homework of several numbers: on a lesson one is handed in at a time.
    tooOften: "Слишком много сдач за час",
    tooOftenMany: "Сдавай сразу несколько номеров",
    // Under the quiet button of a homework that is done already.
    optional: "По желанию: отметки хуже не станут",
    // Spoken when the hand-in was accepted; `leave` is the line under the button while the check runs, `othersLater` — in its place
    // while photos wait that this check does not have.
    sent: "Сдано",
    leave: "Можно уйти: результат придёт в уведомления",
    othersLater: "Остальные фото сдашь, когда закончится проверка",
    // The one line over the numbers when a check has ended: «Верно: 204 · Перерешать: 207 · Проверит учитель: 211 · На фото не
    // нашли: 215». The bell says the same of the last check.
    correct: "Верно: {numbers}",
    counted: "Засчитано не с первого раза: {numbers}",
    redo: "Перерешать: {numbers}",
    // … of a number whose statement has the mistake: its card says «Спроси учителя».
    broken: "Ошибка в условии: {numbers}",
    teacher: "Проверит учитель: {numbers}",
    missing: "На фото не нашли: {numbers}",
    // … of the ones that are not handed in yet: a homework is done by parts, and «не нашли» of a number nobody has looked for sounded like
    // a fault of his (Тимур). The number that was open as he handed in is still «не нашли» in a long homework. Not «Осталось: 112»: right
    // under it stands «Осталось 2 из 2», which counts the number to be solved again as well (Даша).
    left: "Ещё сдать: {numbers}",
    more: "ещё {n}",
    // Over the lines of a check that did not end today: they stand until he closes them. {date} — «25 декабря».
    checkedOn: "Проверено {date}",
    // The check has read no number of the homework at all, in place of the site's three lines about «история проверок» and «партия».
    noneFound: "На фото не нашли ни одного номера из ДЗ. Сдай другое фото",
    // The verdict on the card of its number; the one of `UNCERTAIN` is the site's «Проверит учитель».
    verdictCorrect: "Автопроверка: верно",
    verdictCorrectLater: "Автопроверка: верно, но не с первого раза",
    verdictRedo: "Автопроверка: перерешай",
    verdictMissing: "Автопроверка: на фото не нашли",
    // … of a number that is simply not handed in yet: the line on top says «Ещё сдать» of it.
    verdictLeft: "Ещё не сдан",
    // The verdict of a check before the last one: the last photos had nothing about the number, and the old word is not about them.
    verdictRedoEarlier: "Прошлая проверка: перерешай",
    // … while new photos are being looked at: after that «Автопроверка: верно» is as true as it was.
    verdictCorrectEarlier: "Прошлая проверка: верно",
    verdictCorrectLaterEarlier: "Прошлая проверка: верно, но не с первого раза",
    verdictTeacherEarlier: "Прошлое решение проверит учитель",
    // The check had left it to the teacher, and he has marked it «не решено».
    verdictTeacherRedo: "Учитель посмотрел: перерешай",
    // What the check has read: «Ответ: …» alone could be the right one.
    answer: "Твой ответ на фото: {answer}",
    answerExpandA11y: "Показать ответ полностью: {answer}",
    answerCollapseA11y: "Свернуть ответ: {answer}",
    // Under «верно, но не с первого раза», in grey: what was wrong the time before; the second one — when no answer was read.
    lastTime: "В прошлый раз — твой ответ: {answer}",
    lastTimeRemark: "В прошлый раз: {remark}"
  },
  lesson: {
    startsIn: "через {time}",
    startsSoon: "Занятие начинается…",
    // How the lesson begins, on the tab that waits for it: what will be here, and nothing has to be pressed. `entryCall` — the
    // lesson has a video call. Not the whiteboard: it opens earlier and has its button over the card. {when} — one of `entryWhen`:
    // with the clock alone «В 16:55» of tomorrow was read at 16:30 as «in 25 minutes».
    // «Задачи», not «номера»: beside «видеозвонок» those are the numbers of telephones (Тимур, 7th form, round 8).
    entry: "{when} здесь сами откроются задачи",
    entryCall: "{when} здесь сами откроются задачи и видеозвонок",
    // … when its whiteboard is open already, half an hour before: «В 18:55» promised everything at once. {entry} — one of the two.
    entryBoard: "Доска уже открыта. {entry}",
    entryWhen: { today: "В {time}", tomorrow: "Завтра в {time}", date: "{date} в {time}" },
    // Under «Твоих занятий впереди нет», with the hints on: how a lesson comes here — by a sign-up, or by the teacher alone.
    signUpHint: "Запишись в расписании, и занятие откроется здесь",
    noneHint: "Занятие назначит учитель, оно откроется здесь",
    // Under the requests to join in place of the site's sentence with the title of the lesson: the rows name them.
    pendingNext: "Как только пустят, занятие откроется здесь",
    // The time of a lesson is out, and nobody has answered the request to join it (`pendingOver`, in place of «Ждём ответа учителя»). Of a lesson of his own
    // it is «Время занятия вышло», as on «Обзор» (`dict.schedule.nextUp.kickerOvertime`): the teacher has not finished it yet.
    over: "Занятие закончилось",
    pendingOver: "Учитель не ответил на просьбу",
    // The caption of the lesson that is over and has its whiteboard still open; the second one — the teacher has finished it and its end by the
    // schedule is still ahead.
    boardOf: "Прошло, {range}",
    boardOfEarly: "Учитель завершил занятие раньше",
    // Five minutes before the start (the site's «Начинать можно уже сейчас» did not say what); `starts` — the set is still empty.
    opensEarly: "Начнётся в {time}, а решать номера можно уже сейчас",
    starts: "Начнётся в {time}",
    // Two lessons of his at the same hour (102 · 4.14): the card in the place of a lesson, a row each: «Идёт до 17:40 · Анна Петрова», «Начнётся в 16:40 · …» …
    chooseTitle: "Какое занятие открыть?",
    // … and of one that is over, while it still takes solutions.
    handInUntil: "Можно досдать до {time}",
    // He has pressed one, and no answer has come, or it is not open any more: the page he had stands again under it.
    switchFailed: "Не удалось открыть занятие",
    // The lock of the extra part answers a press, in the line over the numbers or beside the tile, and is spoken: how many are behind it and
    // how many are to be solved. «Закроешь основные» was read as «заперто», and «закрыть» — as closing the app (Кирилл, Полина). `moreOf` —
    // {of} are not counted yet, and {left} of them hold it; `after` — the last one or two by name (`lockHolds`).
    extraLocked: {
      moreForms: ["{n} номер откроется, когда решишь ещё {left}", "{n} номера откроются, когда решишь ещё {left}", "{n} номеров откроются, когда решишь ещё {left}"],
      moreOfForms: ["{n} номер откроется, когда решишь ещё {left} из {of}", "{n} номера откроются, когда решишь ещё {left} из {of}", "{n} номеров откроются, когда решишь ещё {left} из {of}"],
      afterForms: ["{n} номер откроется после № {numbers}", "{n} номера откроются после № {numbers}", "{n} номеров откроются после № {numbers}"]
    },
    // In the line over the numbers once the main ones are counted and extra ones are left; with nothing left it is `common.numbers.allSolved`.
    mainDone: "Основные номера засчитаны: {closed} из {total}",
    // Before «0/6» in the same line: handed in, and the mark is the teacher's.
    withTeacher: "{n} у учителя",
    // … and in how many numbers a solution was sent and has not reached the lesson.
    notSent: "не отправлено: {n}",
    // … and which one, spoken with its tile.
    notSentTile: "не отправлено",
    // … in their place: shots of so many numbers were taken and never handed in. Spoken with a tile — `list.unsent`.
    kept: "фото не сдано: {n}",
    // spoken name of the strip of tiles; a tablet prints it as «1/3»
    closedOf: "Засчитано {closed} из {total}",
    // title of the tablet panel that lists every number of the lesson
    plan: "План занятия",
    // `liveUntil` — the site's `dict.student.lesson.liveUntil`; its English «On until 17:35» was not understood.
    liveUntil: "Идёт до {time}",
    // «Идёт до 17:35 · ещё 59 мин»: the time left of the whole lesson; its figure is the site's «{n} мин»
    // (`dict.planner.common.minutesShort`), the whole phrase is for a screen reader
    left: "ещё {time}",
    lessThanMinuteShort: "< 1 мин",
    remainingMinuteForms: ["Осталась {n} минута", "Осталось {n} минуты", "Осталось {n} минут"],
    remainingLessThanMinute: "Осталось меньше минуты",
    // replace `dict.student.lessonView.noItems` («обновите страницу»): while there may still be a set, and after the end
    noItems: "Номеров пока нет, учитель добавит",
    noItemsOver: "Номеров на этом занятии не было",
    // replace `dict.student.lessonView.submit` / `resubmit` («Сдать фото № 401»): the card is of one number
    submit: "Сдать фото",
    resubmit: "Пересдать",
    // … that waits for the teacher: nothing is asked of him
    resubmitOther: "Сдать другое фото",
    // … with shots of this number that were taken and not sent yet
    submitKept: "Сдать фото · {n}",
    // A solution that was sent and has not arrived: the title over the button, the way to its photos, and the button itself, one press.
    notArrived: "Решение не отправлено",
    openPhotos: "Открыть фото",
    // A frame of the whiteboard he had pressed «Сдать» for and gone: the lesson asks which number it is of, or has refused it. The way back to the frame.
    boardChoice: "Решение с доски не сдано: выбери номер",
    boardFailed: "Решение с доски не сдано",
    toBoard: "К доске",
    sendAgainForms: ["Отправить ещё раз · {n} фото", "Отправить ещё раз · {n} фото", "Отправить ещё раз · {n} фото"],
    // The outcome of a number where the site's one word leaves a question: `results.PARTIAL` is «С ошибками», and under it
    // stood «Верно.»
    partial: "Засчитано, но не с первого раза или с недочётами",
    // The check had counted it, and the teacher has not: no photo is taken for it any more, so it is not «Перерешай».
    returned: "Учитель не засчитал. Спроси его",
    // In place of the site's «Проверит учитель» and «Покажи его учителю»: why, who, and nothing is left for the student to do
    unclear: "Решение не разобрали, проверит учитель",
    // A check that broke off, in place of the site's «…запусти её ещё раз»: nothing is started on a lesson, a photo is handed in
    checkBroke: "Проверка не закончилась. Сдай фото ещё раз",
    checkUnavailable: "Проверка сейчас недоступна. Сдай фото ещё раз через несколько минут",
    // Over the button of a number his homework has counted already: the lesson asks for it all the same, or it waits for the teacher
    solvedInHomework: "В ДЗ уже засчитан. На занятии отметка отдельная",
    countedInHomework: "В ДЗ уже засчитан. Отметку за занятие поставит учитель",
    // Under the button, with the hints on: the site's «До 3 фото · снимок, фото или PDF · JPG, PNG, HEIC, WEBP» in the words that matter
    upTo: "До {max} фото или PDF",
    itemA11y: "{index}. № {number}",
    // Spoken when the check of a photo sent from this screen ends: «№ 010208: Перерешай. Ошибка …»
    outcomeA11y: "№ {number}: {outcome}",
    // The title of «камера или галерея»: what the photo is of.
    photoOf: "Фото решения № {number}",
    refreshFailed: "Не удалось обновить занятие. Показываем сохранённые данные."
  },
  preview: {
    // the title is the site's `dict.student.lessonView.camera.title` («Решение № {number}»), the button is `check.submitForms`.
    // The solution of another number is on its way: this one waits for it, and says so.
    sendingOther: "Отправляем № {number}…"
  }
};

const en: typeof ru = {
  list: {
    active: "Active",
    done: "Done",
    segmentsA11y: "Which homework to show",
    doneEmpty: "Nothing done yet",
    rowA11y: "{title}. {caption}. Solved {done}",
    refreshFailed: "Could not refresh the list. Showing saved data.",
    unsent: "photo not submitted",
    unsentMore: "not all photos are submitted",
    partSentForms: ["{n} photo with your teacher", "{n} photos with your teacher"],
    checked: "new result",
    redo: "solve again",
    stillOpen: "still open",
    stillOpenPart: "can be finished",
    broken: "mistake in the problem",
    isNew: "new",
    changed: "changed",
    empty: "Homework from your teacher will be here"
  },
  homework: {
    titleLoading: "Homework assignment",
    refreshFailed: "Could not refresh the homework. Showing saved data.",
    oldMarksSent: "These marks are from before",
    unmarkedOf: "not marked: {n} of {total}",
    turnOn: "Turn on and check with AI",
    overdue: "You can still submit, your teacher will see it was late",
    changed: "The teacher changed the homework: {changes}",
    changedDeadline: "The teacher changed the deadline",
    solvedBefore: "Nothing to submit",
    withMistakes: "counted with mistakes: {n}",
    noTheoryForTopic: "No theory for “{topic}” yet",
    noteRetryA11y: "Retry saving the question for No. {number}",
    askTeacher: "Ask the teacher",
    notebook: "Solve it in your notebook and take a photo",
    notebookOneByOne: "Solve it in your notebook and take a photo, one problem at a time is fine"
  },
  photos: {
    titleAll: "Photos for the whole homework",
    titleOne: "Solution photo",
    counter: "{count} of {max}",
    limit: "Up to {max} photos at a time. Submit these, then add more",
    sentAt: "Submitted at {time}",
    notHandedIn: "Not submitted yet",
    sentNote: "Submitted photos stay. {next}",
    sentNoteNext: "Wrong one? Submit the right one next",
    notUploadedForms: ["{n} photo not uploaded", "{n} photos not uploaded"],
    upload: "Upload",
    notRemoved: "Photo not removed",
    cropHomework: "Photo: {title}",
    cropNumber: "Photo for No. {n}",
    handedIn: "Submitted photos ({n})",
    handedInBefore: "Submitted earlier ({n})",
    handedInAt: "Submitted {date}",
    attachedAt: "Photos from {date}",
    batchChecked: "Submitted {date} · checked",
    batchFailed: "Submitted {date} · check failed",
    alreadyThere: "This photo is already in the homework",
    alreadyThereForms: ["{n} of the photos is already in the homework", "{n} of the photos are already in the homework"],
    removeOne: "Remove this photo?",
    removeOf: "Remove photo {index} of {total}?",
    removeNote: "It cannot be brought back",
    removeSentLast: "Your teacher can already see it. Without it the homework is not submitted",
    removeSent: "Your teacher can already see it. It cannot be brought back",
    remove: "Remove",
    removing: "Removing…",
    added: "Photos added",
    counterA11y: "Photos attached: {count} of {max}",
    uploadProgressA11y: "Uploading photos: {percent}%",
    tooMany: "You chose {picked} photos; only {added} could be added — there is no room for more."
  },
  check: {
    pollBroken: "The check status is not updating: no connection to the server.",
    submitForms: ["Submit for checking · {n} photo", "Submit for checking · {n} photos"],
    uploading: "Uploading… {percent}%",
    startAi: "Check with AI",
    failed: "Not submitted, the photos are still here",
    failedRejected: "Not submitted: not every photo was accepted",
    tooOften: "Too many submissions in an hour",
    tooOftenMany: "Submit several problems at once",
    optional: "Optional: your marks will not get worse",
    sent: "Submitted",
    leave: "You can leave: we'll send the result to Notifications",
    othersLater: "You can submit the other photos once this check ends",
    correct: "Correct: {numbers}",
    counted: "Correct, not on the first try: {numbers}",
    redo: "Solve again: {numbers}",
    broken: "Mistake in the problem: {numbers}",
    teacher: "Teacher will check: {numbers}",
    missing: "Not found in the photos: {numbers}",
    left: "Still to submit: {numbers}",
    more: "{n} more",
    checkedOn: "Checked on {date}",
    noneFound: "None of the problems were found in the photos. Submit another photo",
    verdictCorrect: "AI check: correct",
    verdictCorrectLater: "AI check: correct, but not on the first try",
    verdictRedo: "AI check: solve again",
    verdictMissing: "AI check: not found in the photos",
    verdictLeft: "Not submitted yet",
    verdictRedoEarlier: "Previous check: solve again",
    verdictCorrectEarlier: "Previous check: correct",
    verdictCorrectLaterEarlier: "Previous check: correct, but not on the first try",
    verdictTeacherEarlier: "The teacher will check the earlier solution",
    verdictTeacherRedo: "Your teacher looked: solve again",
    answer: "Your answer in the photo: {answer}",
    answerExpandA11y: "Show the full answer: {answer}",
    answerCollapseA11y: "Collapse the answer: {answer}",
    lastTime: "Last time your answer was: {answer}",
    lastTimeRemark: "Last time: {remark}"
  },
  lesson: {
    startsIn: "in {time}",
    startsSoon: "The lesson is starting…",
    entry: "{when} the problems will open here automatically",
    entryCall: "{when} the problems and the video call will open here automatically",
    entryBoard: "The board is open already. {entry}",
    entryWhen: { today: "At {time}", tomorrow: "Tomorrow at {time}", date: "On {date} at {time}" },
    signUpHint: "Sign up in the schedule, and the lesson will open here",
    noneHint: "Your teacher will schedule a lesson; it will open here",
    pendingNext: "As soon as you are let in, the lesson opens here",
    over: "The lesson is over",
    pendingOver: "Your teacher did not answer the request",
    boardOf: "Over, {range}",
    boardOfEarly: "The teacher finished the lesson early",
    opensEarly: "Starts at {time}; you can already work on the problems",
    starts: "Starts at {time}",
    chooseTitle: "Which lesson to open?",
    handInUntil: "You can hand in until {time}",
    switchFailed: "Could not open the lesson",
    extraLocked: {
      moreForms: ["{n} problem opens when you solve {left} more", "{n} problems open when you solve {left} more"],
      moreOfForms: ["{n} problem opens when you solve {left} of the other {of}", "{n} problems open when you solve {left} of the other {of}"],
      afterForms: ["{n} problem opens after No. {numbers}", "{n} problems open after No. {numbers}"]
    },
    mainDone: "Main problems counted: {closed} of {total}",
    withTeacher: "{n} with the teacher",
    notSent: "not sent: {n}",
    notSentTile: "not sent",
    kept: "photo not submitted: {n}",
    closedOf: "{closed} of {total} counted",
    plan: "Lesson plan",
    liveUntil: "In progress until {time}",
    left: "{time} left",
    lessThanMinuteShort: "< 1 min",
    remainingMinuteForms: ["{n} minute left", "{n} minutes left"],
    remainingLessThanMinute: "Less than a minute left",
    noItems: "No problems yet, your teacher will add them",
    noItemsOver: "This lesson had no problems",
    submit: "Submit photo",
    resubmit: "Resubmit",
    resubmitOther: "Submit another photo",
    submitKept: "Submit photo · {n}",
    notArrived: "Solution not sent",
    openPhotos: "Open the photos",
    boardChoice: "The board solution is not submitted: choose the problem",
    boardFailed: "The board solution is not submitted",
    toBoard: "To the board",
    sendAgainForms: ["Send again · {n} photo", "Send again · {n} photos"],
    partial: "Accepted, but not on the first try or with flaws",
    returned: "Not counted by the teacher. Ask them",
    unclear: "The solution was unclear, the teacher will check",
    checkBroke: "The check did not finish. Submit the photo again",
    checkUnavailable: "The check is unavailable now. Submit the photo again in a few minutes",
    solvedInHomework: "Already counted in homework. The lesson has its own mark",
    countedInHomework: "Already counted in homework. Your teacher sets the lesson mark",
    upTo: "Up to {max} photos or a PDF",
    itemA11y: "{index}. No. {number}",
    outcomeA11y: "No. {number}: {outcome}",
    photoOf: "Photo of the solution, No. {number}",
    refreshFailed: "Could not refresh the lesson. Showing saved data."
  },
  preview: {
    sendingOther: "Sending No. {number}…"
  }
};

export const studentWork = { ru, en };
