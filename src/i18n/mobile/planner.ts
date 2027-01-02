// Mobile-only strings of the planner area (lessons, lesson board, homework drafts).
// Site texts stay in `dict.planner.*`.
const ru = {
  lessonBoard: {
    // the link beside the photos: `review.open` («Решение») did not say that the answer the AI has read is there too
    review: "Решение и ответ",
    // why the number is in the set (`dict.planner.reasons`): «Новое» under a number read as the state of the work
    reasons: { NEW: "новый номер", GAP: "пробел в теме", REVIEW: "повторение" },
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
    // the figure over the time bar, `dict.planner.lessonBoard.overview.awaitingTotal` («ждёт отметки {n}») for more than one
    awaitingForms: ["ждёт отметки: {n}", "ждут отметки: {n}", "ждут отметки: {n}"],
    // names of a row's controls out of context (explore by touch, the rotor): every row has the same ones
    resultGroupAria: "Итог занятия, {number}",
    resultOptionAria: "{result}, {number}",
    historyAria: "История статуса, {number}",
    attendanceFailed: "Не удалось сохранить посещаемость.",
    // the row of a student whose marks did not reach the server: his sheet is closed, and «7/9» was back at «4/9» without a word
    notSavedForms: ["{n} отметка не сохранилась", "{n} отметки не сохранились", "{n} отметок не сохранилось"],
    // … all of them were to be taken off, and still stand
    notRemovedForms: ["{n} отметка не снята", "{n} отметки не сняты", "{n} отметок не снято"],
    // «{time} без сдач» of a student who has only «не решил» left: with 3/3 marked it said that something was never handed in
    idleRedo: "{time} без пересдачи",
    // red numbers with a photo the teacher has not opened: handed in again after a look, or, once the lesson is over, not read by the check
    unseenForms: ["{n} новое решение", "{n} новых решения", "{n} новых решений"],
    unseenAria: "новое решение",
    // the answer to a late student, for the seconds in which it can be taken back
    // … and once the server has it, until the teacher looks elsewhere: the row keeps its place
    join: { admitting: "Пускаем на занятие", declining: "Отказываем", admitted: "На занятии", declined: "Отказано" },
    // «Перенести» without an answer from the server: the picked time stays in the field, the lesson where it was
    notMoved: "Не перенесено: занятие по-прежнему {when}",
    // the header while the page of a lesson is read and nothing is known of it yet
    loadingTitle: "Занятие",
    // the sheet the attendance chip opens
    attendanceTitle: "Посещаемость · {name}",
    // the marks of a lesson for a girl; for a boy and for a name that cannot be told — the site's `students.lessonResult`
    resultsHer: { SOLVED: "решила", PARTIAL: "с ошибками", NOT_SOLVED: "не решила", SKIPPED: "не успела" },
    // the answer of the bank under the statement: one press for all the numbers of the page
    showAnswer: "Показать ответ",
    hideAnswer: "Скрыть ответ",
    answer: "Ответ",
    // a remark on the card of a number; the note itself is in «Решение и ответ»
    checkerNote: "на фото приписка для проверяющего",
    checkerNoteTitle: "На фото приписка для проверяющего",
    checkerNoteQuoted: "На фото приписка для проверяющего: «{note}»",
    // under a number of the set that counts as done in a homework of the student: «уже в ДЗ до 31 дек.» sent him to solve it again
    solvedInHomework: "в ДЗ уже решено",
    countedInHomework: "в ДЗ уже засчитано, с ошибками",
    // the row of «⋯» before the lesson begins: the cause stands in place of `issueHomework`
    homeworkLater: "ДЗ по итогам — после занятия",
    // «Доска» before its window opens, beside «Видеозвонок с 17:10»
    boardFrom: "Доска с {time}",
    startsByItself: "Занятие начнётся само в {time}",
    // the day before, over the class: when the two buttons that are not there yet will come, and when he sees his numbers. A line of
    // facts, not a hint; on the day itself the first is said by the grey buttons
    opens: {
      boardAndCall: "Доска и видеозвонок с\u00a0{time}",
      board: "Доска с\u00a0{time}",
      numbersOne: "номера у\u00a0ученика с\u00a0{time}",
      numbersMany: "номера у\u00a0учеников с\u00a0{time}"
    },
    // an open lesson before its start, in place of `dict.schedule.board.noParticipants`: its three sentences did not say that nothing
    // has to be done for the sign-up. The second stands under those who have signed up already
    openNobody: "Пока никто не записался. Ученики записываются сами из своего расписания.",
    selfSignUp: "Записываются и отписываются сами, у себя в «Расписании»",
    // a lesson that is over, had no sign-up and had nobody: its student was taken out of the school
    nobodyWas: "На занятии не было учеников",
    // of a lesson that runs or is over, in place of the site's «отмечено {count}», «решили {count}» and «решено {count}»: the figure is green and
    // yellow together, and «решено» is the word of the green mark alone
    countedTotal: "засчитано {count}",
    // over the tiles of the extra part: apart by a gap alone, they were taken for a mistake of the app
    extraNumbers: "дополнительные",
    // the dialog «Завершить занятие сейчас?»: whose work waits, what is written to whom
    finish: {
      awaitingForms: [
        "Ждёт отметки: {n} — {names}. Без неё запишется «{result}».",
        "Ждут отметки: {n} — {names}. Без неё запишется «{result}».",
        "Ждут отметки: {n} — {names}. Без неё запишется «{result}»."
      ],
      // … of those the finish does not close: nobody but the teacher has judged them
      awaitingStaysForms: [
        "Ждёт отметки: {n} — {names}. Отметку можно поставить и после занятия.",
        "Ждут отметки: {n} — {names}. Отметку можно поставить и после занятия.",
        "Ждут отметки: {n} — {names}. Отметку можно поставить и после занятия."
      ],
      // … and of some of both: «Без отметки 1 запишется «не решила», 2 останутся вам»
      awaitingBothForms: [
        "Ждёт отметки: {n} — {names}. Без отметки {closes}, {stays}.",
        "Ждут отметки: {n} — {names}. Без отметки {closes}, {stays}.",
        "Ждут отметки: {n} — {names}. Без отметки {closes}, {stays}."
      ],
      closesForms: ["{n}\u00a0запишется «{result}»", "{n}\u00a0запишутся «{result}»", "{n}\u00a0запишутся «{result}»"],
      staysForms: ["{n}\u00a0останется вам", "{n}\u00a0останутся вам", "{n}\u00a0останутся вам"],
      allMarked: "Все сданные работы отмечены.",
      leftForms: [
        "{n} несданный номер получит «{result}».",
        "{n} несданных номера получат «{result}».",
        "{n} несданных номеров получат «{result}»."
      ],
      neverJoined: "Не заходили: {names} — запишется «{result}».",
      neverJoinedHim: "Не заходил: {names} — запишется «{result}».",
      neverJoinedHer: "Не заходила: {names} — запишется «{result}».",
      andMore: "и ещё {n}",
      timeLeft: "До конца по расписанию {left}.",
      correctLater: "Отметки можно поправить и потом."
    },
    // the homework made from this lesson, over its button and under the names of «Новое ДЗ»
    homework: {
      issued: "ДЗ выдано: {names}",
      until: "до {when}",
      drafted: "черновик: {names}",
      draftSolo: "Черновик ДЗ, ученик его не видит",
      draftMany: "Черновик ДЗ, ученики его не видят",
      more: "Выдать ещё ДЗ",
      already: "ДЗ уже выдано",
      alreadyUntil: "ДЗ уже выдано, до {date}"
    },
    // the «−» / «+» of «Сколько номеров добавить» in the AI pick sheet
    addCountDecrease: "На один меньше",
    addCountIncrease: "На один больше",
    // the three modes of that sheet on a phone: the full names (still spoken) were cut to «Добавить к наб…»
    aiModeShort: { append: "Добавить", edit: "Изменить", replace: "Заменить" }
  },
  // The row of a student whose pick has failed, on a lesson and in a draft: «Ошибка» did not say of what. Why it failed is told
  // in his sheet.
  planState: {
    pickFailed: "ИИ не подобрал номера",
    editFailed: "ИИ не изменил набор",
    // `planErrors.editNoChanges` when the app knows what was asked: the teacher sees his own words and how to say it better
    editNoChanges: "По просьбе «{wish}» ничего не изменилось. Назовите номера, например: «убери {numbers}».",
    // … after a restart it does not know, and the site's «По этой просьбе менять нечего» pointed at nothing
    editNoChangesOld: "Последняя просьба к ИИ ничего не изменила. Номера можно убрать и добавить вручную.",
    // `planErrors.noCandidates` and `homeworkNoCandidates` are silent about the numbers that lie in another draft
    noCandidates: "Свободных номеров по этой просьбе нет: они решены, выданы, были на занятии или лежат в другом черновике."
  },
  lessonsList: {
    // the header button; its full name («Составить занятие») is the site's and stays the spoken one
    compose: "Составить",
    // a teacher who has had no lesson yet; for the developer the list is the whole school's
    empty: "Здесь будут ваши занятия",
    emptySchool: "Занятий пока нет",
    openLesson: "Открыть занятие «{title}»",
    // beside «Показать ещё» of the past lessons: the calendar, on the day of the last one shown
    byDate: "Найти по дате",
    // names of the figures in the tablet panel of the selected lesson
    selecting: "Подбор",
    errors: "Ошибки"
  },
  lessonNew: {
    noStudents: "Учеников пока нет",
    // the main button until the lesson has a time ahead: it opens the date (a grey «Составить занятие» did not say what it waits for)
    setTime: "Поставить время",
    // the first line of the open lesson, always there: who will see it is a consequence. `kinds.openHint` of the site was a hint, and its
    // «на доске занятия» was read as «Доска», the sheet for drawing
    openMeans: "Увидят все ученики школы и запишутся сами. Номера — на\u00a0странице занятия",
    // a lesson that was begun and not made: over the students of the chooser, with the way to throw it away
    continueOf: "Продолжить: {name}",
    discard: "Убрать начатое занятие",
    // … the open lesson, whose form is behind the other tab
    continueOpen: "Продолжить: открытое занятие",
    discardOpen: "Убрать начатое открытое занятие",
    durationDecrease: "Уменьшить на 5 минут",
    durationIncrease: "Увеличить на 5 минут",
    // the teacher's own lessons at the time he is choosing: a warning, nothing is forbidden
    busy: "В это время у вас: {lessons}",
    busyLesson: "{title}, {time}",
    busyMore: "и\u00a0ещё\u00a0{n}",
    // the first start of that day from which the whole lesson fits; a press puts it into the field
    freeFrom: "Свободно с {time}",
    // the student's nearest lesson, with whichever teacher, falls into the time that is being chosen
    busyStudent: "У ученика в это время уже занятие: {time}",
    // … of one that begins before the picked time: when it is over, the server does not say
    busyStudentBefore: "У ученика в {time} начинается другое занятие",
    // the two ends of «Скорость решения» in the open list (between them the site's «{n} из 10»)
    speedSlow: "1 — медленно",
    speedFast: "10 — быстро"
  },
  // Who hears about it from the school: under «Перенести», at the student of a new lesson and in the question of the deletion
  told: {
    one: "{name} получит уведомление",
    many: "{names} получат уведомление",
    forms: ["{n} ученик получит уведомление", "{n} ученика получат уведомление", "{n} учеников получат уведомление"],
    self: "получит уведомление"
  },
  // The question «Удалить занятие?», one for the lists and the lesson: each sentence only when it is true (`deleteQuestion`)
  lessonDelete: {
    what: "«{title}», {when}.",
    one: "Ученик: {name}.",
    many: "Ученики: {names}.",
    sets: "Набор номеров удалится.",
    setsKeep: "Набор номеров удалится, отметки останутся.",
    final: "Вернуть нельзя.",
    // the answer, on the page the teacher comes back to
    done: "Занятие удалено: {who}, {when}"
  },
  lessonMenu: {
    // the row right above «Удалить занятие»: the site's bare «Отказаться» (`schedule.card.release`) did not say from what
    stopLeading: "Отказаться вести",
    // in its place once the lesson has begun: the site's own words (`schedule.card.releaseStarted`); its English was a riddle
    stopLeadingLate: "Отказаться можно до начала",
    // in the place of «Перенести» once the lesson has begun (102 · 3.1)
    moveLate: "Перенести можно до начала",
    // the answer over the dock of a list: its row may have left the day that is on the screen. Who — the only student, else the lesson
    moved: "Занятие перенесено: {who}, {when}"
  },
  handout: {
    title: "Задания",
    answersTitle: "Ответы",
    failed: "Не удалось подготовить PDF. Попробуйте ещё раз.",
    // replaces `dict.apiPlanner.lessons.pdfRendererFallback` (Ctrl+P is an instruction for a browser)
    rendererUnavailable:
      "PDF сейчас не собрать: рендерер на сервере недоступен. Откройте версию для печати и сохраните её как PDF."
  },
  draftNew: {
    // `dict.planner.homeworkPlans.new.forStudent` as long as the search field of a phone: the site's text («… ученика», “Who
    // the homework is for — student name or login”) is cut in the middle of a word there and stays the spoken one
    forStudent: "Кому ДЗ — имя или логин",
    // the placeholder of the wish in «По итогам занятия», where an empty field is an answer too; in the form of `common.aiWish`. That a
    // number of problems can be asked for nobody had guessed
    lessonNote: "Например: 6 номеров. Пусто\u00a0— темы этого занятия",
    // over that field, of a student the AI may not read about: the site's line («Напишите тему и уровень») asked for what an empty field gives
    lessonByNote: "Сведения об этом ученике нейросеть не получает. О самом ученике не пишите.",
    lessonByNoteFor: "Без сведений об ученике нейросеть подберёт для: {names}. О самих учениках не пишите.",
    // ✕ of «Продолжить: …» over the students (`lessonNew.continueOf`)
    discard: "Убрать начатое ДЗ",
    // several students for one homework (102 · 2.1): the button under the name, the title and the field of the sheet it opens
    oneMore: "Ещё ученику",
    who: "Кому ДЗ",
    nameOrLogin: "Имя или логин",
    // nobody is ticked: the main button; after a lesson there is no sheet, and the press says what to do
    pickStudent: "Выбрать ученика",
    tickStudents: "Отметьте учеников галочкой",
    // on the card of a number: whom it does not fit
    skipsOne: "{name} не получит: уже засчитан",
    skipsMany: "{names} не получат: уже засчитан",
    countedAll: "Уже засчитан всем",
    inHomeworkOf: "Уже в ДЗ: {names}"
  },
  drafts: {
    openDraft: "Открыть черновик «{title}»",
    // when a draft was made: under the caption of one that has waited for two weeks, and on its page; of a fresh one it is only spoken
    made: "собран {date}",
    // nothing here at all: what this place is for, and where to look for a homework that was issued from the card of a student
    emptyWhere: "Здесь ДЗ, которые вы ещё не выдали. Выданные\u00a0— у\u00a0ученика, в\u00a0«ДЗ»",
    // the answer to «Выдать» (`issuedText`): one student with how many numbers, several by their first names; `issuedTo` of the site
    // («ДЗ выдано: 1 ученику.») left the teacher to check whom he had given what
    issuedOne: ["ДЗ выдано: {name}, {n} номер, до {when}", "ДЗ выдано: {name}, {n} номера, до {when}", "ДЗ выдано: {name}, {n} номеров, до {when}"],
    issuedMany: "ДЗ выдано: {names}, до {when}"
  },
  draftBoard: {
    actions: "Действия с черновиком",
    // the last row of a student's sheet, whose title is his name (on the site the name itself is the link)
    studentCard: "Карточка ученика",
    // «Новое ДЗ» with this one's wish and deadline, on the choice of the student
    sameForAnother: "Такое же ещё ученику",
    // of an empty set whose pick has failed: the same request would find the same
    changeWish: "Изменить просьбу",
    // the way to the numbers the pick could not take; how many they are stands on its right
    otherDraft: "Черновик «{title}»"
  },
  schedule: {
    capacityDecrease: "Меньше мест",
    capacityIncrease: "Больше мест",
    // places taken of the capacity, «3/10», on the clock line of an open lesson that is being entered
    seatsShort: "{taken}/{capacity}",
    // a lesson led by a developer: the server tells that it has a leader and keeps his name (`schedule.card.noTeacher` is the opposite)
    leaderAssigned: "Ведущий уже назначен",
    // the state of a lesson nobody leads, in «Можно вести»; the site's «Ведущий пока не назначен» is spoken
    needsLeader: "нужен ведущий",
    // over «Вести занятие» / «Вести тоже»: what the press will do, and until when it can be undone. A consequence, not a hint
    leadMeans: "Занятие будет среди ваших. Отказаться можно до\u00a0начала",
    leadForGood: "Занятие уже идёт: отказаться будет нельзя",
    // the answer to «Вести занятие», with «Открыть» beside it
    leadTaken: "Теперь вы ведёте: {title}, {when}",
    // behind «Идёт сейчас» of a lesson of his own, where the row says whose it is (102 · 4.4); alone it is the site's «Вы ведёте»
    ownShort: "вы ведёте",
    // «Составить» under an empty day, as it is spoken: of which day (102 · 4.3)
    composeOn: "Составить занятие: {date}",
    // two of the teacher's own lessons at one time: at both rows, on its own line or behind «Вы ведёте»; where it breaks, it breaks before «по»
    clash: "накладка по\u00a0времени",
    // beside «Вы ведёте»: the longer one took a line of its own there and read as a scrap
    clashShort: "накладка",
    // under the date of the picked day, one line of three facts, all about that day: itself (from two own lessons on), its week, its month
    ownDay: "Вы ведёте {lessons}, {time}",
    ownWeek: "за неделю {lessons}, {time}",
    // … the month by its name: «за неделю провели 5» over «за месяц провели 3» read as a mistake on the 2nd of January
    ownMonth: "за {month} {lessons}, {time}",
    // … of a week and a month that are going on: how many lessons are over and how many are left. The line of the day has said «Вы» and
    // «занятий», and a word more would give each of the two a second line of a small phone
    ownWeekHeld: "за неделю провели\u00a0{held} ({time}), впереди\u00a0{n}",
    ownMonthHeld: "за {month} провели\u00a0{held} ({time}), впереди\u00a0{n}",
    // why the sum is less than the rows: a hint
    ownTogether: "Занятия в одно время считаются один раз",
    // a day more than 45 days ago, whose lessons come from «Занятия»: under them, and in place of «В этот день занятий нет»
    pastOwn: "Показаны только ваши занятия",
    pastOwnNone: "Ваших занятий в этот день не было"
  }
};

const en: typeof ru = {
  lessonBoard: {
    review: "Solution and answer",
    reasons: { NEW: "new problem", GAP: "gap in the topic", REVIEW: "revision" },
    print: "Print version",
    finishConfirm: "Finish",
    noTime: "A lesson without a time never starts",
    joinRequests: "Asking to join",
    bankLoading: "Loading the problem bank…",
    bankFailed: "Could not load the problem bank.",
    awaitingForms: ["to mark: {n}", "to mark: {n}"],
    resultGroupAria: "Lesson result, {number}",
    resultOptionAria: "{result}, {number}",
    historyAria: "Status history, {number}",
    attendanceFailed: "Could not save attendance.",
    notSavedForms: ["{n} mark not saved", "{n} marks not saved"],
    notRemovedForms: ["{n} mark not removed", "{n} marks not removed"],
    idleRedo: "{time} without a redo",
    unseenForms: ["{n} new solution", "{n} new solutions"],
    unseenAria: "new solution",
    join: { admitting: "Letting in", declining: "Declining", admitted: "In the lesson", declined: "Declined" },
    notMoved: "Not moved: the lesson is still {when}",
    loadingTitle: "Lesson",
    attendanceTitle: "Attendance · {name}",
    resultsHer: { SOLVED: "solved", PARTIAL: "with mistakes", NOT_SOLVED: "not solved", SKIPPED: "not reached" },
    showAnswer: "Show answer",
    hideAnswer: "Hide answer",
    answer: "Answer",
    checkerNote: "a note to the checker on the photo",
    checkerNoteTitle: "A note to the checker on the photo",
    checkerNoteQuoted: "A note to the checker on the photo: “{note}”",
    solvedInHomework: "already solved in homework",
    countedInHomework: "already counted in homework, with mistakes",
    homeworkLater: "Homework comes after the lesson",
    boardFrom: "Board from {time}",
    startsByItself: "The lesson starts by itself at {time}",
    opens: {
      boardAndCall: "Board and video call from\u00a0{time}",
      board: "Board from\u00a0{time}",
      numbersOne: "problems for the student from\u00a0{time}",
      numbersMany: "problems for the students from\u00a0{time}"
    },
    openNobody: "Nobody has signed up yet. Students sign up themselves from their schedule.",
    selfSignUp: "They sign up and cancel by themselves, in their “Schedule”",
    nobodyWas: "There were no students",
    countedTotal: "{count} counted",
    extraNumbers: "extra",
    finish: {
      awaitingForms: ["Waiting for a mark: {n} — {names}. Without it “{result}” is recorded.", "Waiting for a mark: {n} — {names}. Without it “{result}” is recorded."],
      awaitingStaysForms: [
        "Waiting for your mark: {n} — {names}. You can mark it after the lesson.",
        "Waiting for your mark: {n} — {names}. You can mark them after the lesson."
      ],
      awaitingBothForms: ["Waiting for your mark: {n} — {names}. Without it {closes}, {stays}.", "Waiting for your mark: {n} — {names}. Without it {closes}, {stays}."],
      closesForms: ["{n}\u00a0will be “{result}”", "{n}\u00a0will be “{result}”"],
      staysForms: ["{n}\u00a0stays for you", "{n}\u00a0stay for you"],
      allMarked: "All handed-in work is marked.",
      leftForms: ["{n} not handed in: “{result}” is recorded.", "{n} not handed in: “{result}” is recorded."],
      neverJoined: "Never joined: {names} — “{result}” is recorded.",
      neverJoinedHim: "Never joined: {names} — “{result}” is recorded.",
      neverJoinedHer: "Never joined: {names} — “{result}” is recorded.",
      andMore: "and {n} more",
      timeLeft: "{left} left by the schedule.",
      correctLater: "Marks can be corrected later."
    },
    homework: {
      issued: "Homework issued: {names}",
      until: "until {when}",
      drafted: "draft: {names}",
      draftSolo: "Homework draft, the student cannot see it",
      draftMany: "Homework draft, students cannot see it",
      more: "Assign more homework",
      already: "homework already issued",
      alreadyUntil: "homework already issued, until {date}"
    },
    addCountDecrease: "One fewer",
    addCountIncrease: "One more",
    aiModeShort: { append: "Add", edit: "Change", replace: "Replace" }
  },
  planState: {
    pickFailed: "The AI selected no problems",
    editFailed: "The AI did not change the set",
    editNoChanges: "Nothing changed for “{wish}”. Name the problems, e.g. “remove {numbers}”.",
    editNoChangesOld: "The last request to the AI changed nothing. Problems can be added and removed by hand.",
    noCandidates: "No free problems for this request: they are solved, issued, used at a lesson or in another draft."
  },
  lessonsList: {
    compose: "New lesson",
    empty: "Your lessons will be here",
    emptySchool: "No lessons yet",
    openLesson: "Open lesson “{title}”",
    byDate: "Find by date",
    selecting: "Selection",
    errors: "Errors"
  },
  lessonNew: {
    noStudents: "No students yet",
    setTime: "Set the time",
    openMeans: "Every student of the school will see it and sign up. Problems are given on the lesson page",
    continueOf: "Continue: {name}",
    discard: "Discard the started lesson",
    continueOpen: "Continue: open lesson",
    discardOpen: "Discard the started open lesson",
    durationDecrease: "Decrease by 5 minutes",
    durationIncrease: "Increase by 5 minutes",
    busy: "You already have at this time: {lessons}",
    busyLesson: "{title}, {time}",
    busyMore: "and\u00a0{n}\u00a0more",
    freeFrom: "Free from {time}",
    busyStudent: "The student already has a lesson then: {time}",
    busyStudentBefore: "The student has another lesson starting at {time}",
    speedSlow: "1 — slow",
    speedFast: "10 — fast"
  },
  told: {
    one: "{name} will be notified",
    many: "{names} will be notified",
    forms: ["{n} student will be notified", "{n} students will be notified"],
    self: "will be notified"
  },
  lessonDelete: {
    what: "“{title}”, {when}.",
    one: "Student: {name}.",
    many: "Students: {names}.",
    sets: "The set of problems will be deleted.",
    setsKeep: "The set will be deleted, the marks stay.",
    final: "This cannot be undone.",
    done: "Lesson deleted: {who}, {when}"
  },
  lessonMenu: {
    stopLeading: "Stop teaching",
    stopLeadingLate: "You can't step down once it starts",
    moveLate: "Can be moved only before it starts",
    moved: "Lesson moved: {who}, {when}"
  },
  handout: {
    title: "Problems",
    answersTitle: "Answers",
    failed: "Could not prepare the PDF. Please try again.",
    rendererUnavailable:
      "The PDF cannot be built right now: the server renderer is unavailable. Open the print version and save it as a PDF."
  },
  draftNew: {
    forStudent: "Homework for — name or login",
    lessonNote: "E.g. 6 problems. Empty\u00a0— the topics of this lesson",
    lessonByNote: "AI gets no information about this student. Do not write about them.",
    lessonByNoteFor: "AI gets no information about: {names}. Do not write about the students.",
    discard: "Discard the started homework",
    oneMore: "One more student",
    who: "Who gets it",
    nameOrLogin: "Name or login",
    pickStudent: "Pick a student",
    tickStudents: "Tick the students in the list",
    skipsOne: "{name} won't get it: already counted",
    skipsMany: "{names} won't get it: already counted",
    countedAll: "Already counted for everyone",
    inHomeworkOf: "Already in homework: {names}"
  },
  drafts: {
    openDraft: "Open draft “{title}”",
    made: "made on {date}",
    emptyWhere: "Homework you have not assigned yet. Assigned homework is on the student's “Homework” tab",
    issuedOne: ["Homework assigned: {name}, {n} problem, due {when}", "Homework assigned: {name}, {n} problems, due {when}"],
    issuedMany: "Homework assigned: {names}, due {when}"
  },
  draftBoard: {
    actions: "Draft actions",
    studentCard: "Student card",
    sameForAnother: "The same for another student",
    changeWish: "Change the request",
    otherDraft: "Draft “{title}”"
  },
  schedule: {
    capacityDecrease: "Fewer places",
    capacityIncrease: "More places",
    seatsShort: "{taken}/{capacity}",
    leaderAssigned: "A teacher is already assigned",
    needsLeader: "needs a teacher",
    leadMeans: "The lesson will be among yours. You can step down before it starts",
    leadForGood: "The lesson is already on: you will not be able to step down",
    leadTaken: "You now teach: {title}, {when}",
    ownShort: "you teach this",
    composeOn: "Compose a lesson: {date}",
    clash: "time clash",
    clashShort: "clash",
    ownDay: "You teach {lessons}, {time}",
    ownWeek: "{lessons} in the week, {time}",
    ownMonth: "{lessons} in {month}, {time}",
    ownWeekHeld: "{held}\u00a0held in the week ({time}), {n}\u00a0ahead",
    ownMonthHeld: "{held}\u00a0held in\u00a0{month} ({time}), {n}\u00a0ahead",
    ownTogether: "Lessons at the same time are counted once",
    pastOwn: "Only your own lessons are shown",
    pastOwnNone: "You had no lessons that day"
  }
};

export const planner = { ru, en };
