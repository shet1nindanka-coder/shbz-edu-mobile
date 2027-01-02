// Mobile-only strings of the student area (home, theory, homework, live lesson, deadlines, info).
// Site texts stay in `dict.student.*`; here are native replacements for web-only wording
// (docs/spec/09-data-i18n-math.md §3.5) and strings the site does not have.
//
// The text diet (docs/design/glass-over-paper.md §1a): a string here is one or two words, a figure's
// name, or an accessible name that says what the screen shows without words. No sentences for the eye.
const ru = {
  // The field under a problem. On the wire it is the student's note, which the teacher reads. The site's «Заметка — её увидит
  // учитель…» was taken for the place of the answer and for a note to oneself, so the app calls it what it is for.
  note: {
    placeholder: "Вопрос учителю: что непонятно?",
    name: "Вопрос учителю, № {number}",
    // Under a text that is saved: who reads it. A consequence, not a hint.
    seen: "Учитель видит этот вопрос",
    // In its place while he writes: the question goes when it is finished, not at every pause (102 · 5.7).
    draft: "Учитель увидит, когда допишешь",
    // In the place of «Сохранено» after the field was emptied: a question, a note to oneself; the button beside it.
    cleared: "Вопрос удалён",
    ownCleared: "Заметка удалена",
    undo: "Вернуть",
    // The field of a number that stands in none of the student's homeworks: the teacher reads the notes of homework numbers
    // alone, so this one is no question and does not promise an answer.
    own: "Заметка для себя — учитель её не увидит",
    ownName: "Заметка для себя, № {number}. Учитель её не увидит",
    notSeen: "Учитель это не увидит: спроси на\u00a0занятии",
    // … of the lesson that is on.
    askAtLesson: "Учитель это не увидит: спроси на доске или в видеозвонке",
    failed: "Вопрос не сохранился.",
    // the draft is kept on the device while there is no connection (02 Q12); the one wording of this
    // state for every note field of the student (number screen and homework cards)
    queued: "Сохраним при подключении",
    // online, but the last save got no answer (timeout, server unreachable): the app tries again by itself
    retrying: "Не сохранено, повторим"
  },
  home: {
    // The overview greets by the first name: «Привет, Илья».
    greeting: "Привет, {name}",
    greetingNoName: "Привет",
    streakFailed: "Не удалось загрузить огонёк.",
    // Title of the week card over its bare figures (98 R9); the site says it in one sentence, which is the spoken name.
    weekTitle: "За 7 дней",
    // The same card without marks: the site's words, and in English its own ones («No problems done» — none is left to do?).
    weekEmpty: "За 7 дней ни одного номера",
    // The hint of the week card: what lights the flame. The site's «Засчитываются и отметки учителя» seven of nine pupils could not
    // relate to anything (round 7); it is spoken with the flame. «Новый»: a number that was counted before lights nothing (102 · 5.6).
    streakHint: "Огонёк — дни подряд, когда засчитан новый номер",
    // In the place of the site's `weekly.keepAlive` / `igniteToday`, «Сдай ДЗ на проверку или реши номер на занятии — …»: a homework whose
    // numbers were counted already was handed in, and the flame stayed out (102 · 5.6).
    keepAliveNew: "Реши новый номер — огонёк не погаснет",
    igniteNew: "Реши новый номер — огонёк загорится",
    // The same when every homework is done: on a lesson a number lights it also when it is not new.
    keepAliveAtLesson: "Реши номер на занятии — огонёк не погаснет",
    igniteAtLesson: "Реши номер на занятии — огонёк загорится",
    // «Мой прогресс» without marks: one line. «Отметок пока нет» was read as school grades.
    progressEmpty: "Решённых номеров пока нет",
    // … over the column of its fractions: green and yellow together, which is not the «решено» of the week card.
    progressColumn: "засчитано",
    // … with how many that makes in all the topics, also those behind «Показать ещё» (102 · 7.16). Of nothing but red marks the word alone.
    progressTotal: "засчитано\u00a0{n}",
    // The same of one topic: under the title of its sheet, and spoken with its row.
    progressDone: "Засчитано {done} из {total}",
    // The last group of that sheet: the unmarked numbers that nothing asks for. «Не отмечено» alone looked like a debt.
    progressUnset: "Сейчас не заданы",
    // What the colours of the bars mean and what the grey is; the site's hint names the colours alone.
    progressHint: "Зелёное — решено, жёлтое — с ошибками (тоже засчитано), красное — не решено, серое — без отметки.",
    // What a topic row of «Мой прогресс» opens: the sheet with the topic's numbers.
    progressSheetA11y: "{topic}: номера темы",
    // The main button of «С чего начать», and of the empty place of the homeworks while no lesson is ahead: «Занятие» has «Записаться» for
    // the same step. The line over it is `m.studentWork.list.empty`: one emptiness had three phrases (Тимур, round 8).
    starterSignUp: "Записаться на занятие",
    // Spoken with that button: how many of them there are. The site's sentence (`studentHome.starter.openLessonsForms`, «А пока
    // можно записаться…») goes on from a line the app does not have.
    openLessonsForms: [
      "Можно записаться на открытое занятие: в расписании {n} занятие.",
      "Можно записаться на открытое занятие: в расписании {n} занятия.",
      "Можно записаться на открытое занятие: в расписании {n} занятий."
    ]
  },
  theory: {
    openAria: "Открыть теорию по теме «{title}»",
    downloadAria: "Скачать файл теории по теме «{title}»",
    // Under the topics of the student's own nearest lesson; {when} — «сегодня», «завтра», «ср, 30 декабря».
    forLesson: "к занятию: {when}",
    // The last line of the list, when a topic of his own is not in it: it held only what has a file, and ended without a word.
    restNone: "По остальным темам теории пока нет"
  },
  number: {
    // Where the problem is set: the homework it belongs to, under that homework's own label («ДЗ 2 · …»).
    inHomework: "Задан в {homework}",
    // … and under a name the teacher gave it, or, of the first one of a topic, under that topic (102 · 1.10).
    inNamedHomework: "Задан в ДЗ «{homework}»",
    // The same of a homework that is done.
    wasInHomework: "Был в {homework}",
    wasInNamedHomework: "Был в ДЗ «{homework}»",
    // The lesson that is on now has it.
    atLesson: "Задан на занятии",
    // An unsolved one that is set nowhere: nothing has to be done with it.
    nowhere: "Сейчас не задан: в твоих ДЗ его нет",
    // … that is marked «не решено»: where the red has come from. Which of the two the app does not know.
    nowhereMarked: "Сейчас не задан: отметка с занятия или от учителя",
    // A solved one of no homework: «в твоих ДЗ его не было» only denied, and the green had come from somewhere (round 7).
    neverSet: "Отметка — с занятия или от учителя",
    // … when the phone remembers the number from a lesson (Тимур, round 8: it said «или» of a mark he had got an hour ago).
    markedAtLesson: "Отметка — с занятия",
    // The mark of a number whose homework has photos on its page that were never handed in: `m.common.numbers.oldMark` would leave out the
    // teacher, who sees them; «Отметку поставит учитель или автопроверка» over a red 204 explained nothing (Полина, round 8).
    oldMarkUnsent: "Отметка — с прошлой работы или от учителя",
    // Of a lesson that is over: a solution was handed in there and is not marked; {when} — «сегодня в 17:36». The first one while its
    // check was still on, the last one when it was wrong, with the remark under it.
    handedInAtLesson: "Сдано на занятии {when}",
    waitsAfterLesson: "Сдано на занятии {when}, отметку поставит учитель",
    // … of a check that has run and could not read the solution: not the same as one that was left out (Софья).
    unclearAfterLesson: "Сдано на занятии {when}, решение не разобрали: проверит учитель",
    redoAfterLesson: "На занятии: перерешай",
    // Spoken: the place of «Автопроверка: …» while the page of the homework is being read.
    checkReading: "Автопроверка: загружаем",
    // In the place of the theory of its topic: he went to look for it in «Теория» (Саша).
    noTheory: "Теории по этой теме пока нет"
  },
  info: {
    // Over the table of points: what the framed cell means. With the hints on the site's sentence stands there.
    threshold: "Порог: {primary} первичных → {secondary} тестовых, в рамке",
    // The start of that line: which of the two EGE exams it is, and in English what the EGE is.
    level: "Профильный уровень"
  },
  schedule: {
    // Words of the site's lesson card (`dict.schedule.card`), spread over them (`useLessonCardTexts`). The Russian ones are the site's own (a
    // test compares them); the English ones say what will happen: “Cancel my place” stood beside “Keep my place”, and cancel means «do
    // nothing» in every other window.
    card: {
      teacher: "Ведёт {name}",
      teachers: "Ведут: {names}",
      assignedBadge: "Назначено учителем",
      signUp: "Записаться",
      cancel: "Отменить запись",
      cancelStarted: "Запись не отменить: занятие идёт",
      cancelConfirmTitle: "Отменить запись?",
      cancelConfirmKeep: "Не отменять"
    },
    // The button that answers «Отменить запись?»; while it runs.
    cancelConfirm: "Отменить запись",
    cancelPending: "Отменяем…",
    // Under the card of the next lesson, with the hints on: the site's `nextUp.noteUpcoming` does not say where the way in is.
    noteUpcoming: "Вход — во вкладке «Занятие», за {minutes}\u00a0минут до начала",
    // The sheet of a lesson he is not in, before he signs up: where such a lesson takes place at all (Марк, a newcomer).
    place: "Пройдёт в приложении, во вкладке «Занятие»",
    // … of one that is on, to be let into, before the request and after it; over that very tab.
    ifLetIn: "Пустят — откроется во вкладке «Занятие»",
    ifLetInHere: "Пустят — откроется здесь",
    // The sheet of an own lesson that is ahead: where and when one goes in. {when} is one of the three below it.
    entry: "Вход — во вкладке «Занятие», {when}",
    // The same sheet over that very tab.
    entryHere: "Вход — на этой странице, {when}",
    entryToday: "с {time}",
    entryTomorrow: "завтра с {time}",
    entryDate: "{date} с {time}",
    individual: "Индивидуальное",
    // The teacher has moved the lesson: the first fact of its time, like «изменено» of a homework.
    moved: "перенесено",
    // An open lesson without a limit of places, in its window.
    seatsFree: "Записано: {taken}, мест хватит всем",
    seatsFreeNone: "Мест хватит всем",
    // … whose video call holds fewer people, said in a line of its own (`callSeatsShort`): «Мест хватит всем» would argue with it, and the site's bare
    // «Записано: 2» left it open how many places there are (Вера, round 10).
    seatsUnlimited: "Записано: {taken}, число мест не ограничено",
    seatsUnlimitedNone: "Число мест не ограничено",
    // Over «Записаться»: a consequence, said before the press.
    canCancel: "Запись можно отменить до начала",
    // In the place of the button while there are no seats; {action} — the button that comes back.
    fullWait: "Освободится место — здесь появится «{action}»",
    // The question «Отменить запись?», after the name of the lesson and when it is: of a lesson with a limit of places
    cancelSeat: "Место может занять другой ученик.",
    // … and with the sign-up goes the set the teacher has made for him.
    cancelNumbers: "Номера, которые подобрал тебе учитель, пропадут.",
    // Takes the place of `canCancel` in the window that comes back.
    cancelled: "Запись отменена",
    // A request that did not go through: how things stand now. The server's reason stands under it, when there is one.
    failed: {
      signUp: "Запись не прошла",
      cancel: "Запись не отменена, ты в списке",
      requestJoin: "Просьба не отправлена",
      withdrawRequest: "Просьба не отозвана"
    },
    // The label of a lesson that is over, in its window: his own one, and one of others — led by his teacher, it looked like one he had
    // missed (Вера).
    pastOwn: "Твоё занятие · прошло",
    pastOther: "Прошло · тебя в списке не было",
    // … that the teacher has finished before its time: «Сегодня, 16:05–17:35» and «прошло» at 16:42 argued with each other (Кирилл). The line
    // of its time has no end then.
    pastOwnEarly: "Твоё занятие · закончилось раньше",
    pastOtherEarly: "Закончилось раньше · тебя в списке не было",
    startedToday: "Сегодня в {time}",
    // … of one he had asked to be let into: the words of «Занятие» (`m.studentWork.lesson.pendingOver`), for as long as it says them.
    pastAsked: "Прошло · учитель не ответил на просьбу",
    // … and of one of others that is on.
    activeOther: "Идёт сейчас · тебя в списке нет",
    // Under the way in: the local reminder of lessons is on; the button that switches it on.
    reminderOn: "Напомним за 10 минут",
    reminderAsk: "Напоминать о занятиях за 10 минут",
    // Two own lessons at one hour: said before one signs up, forbids nothing.
    busy: "В это время у тебя уже: {title}, {time}",
    // The other one is a lesson he has asked to be let into.
    busyAsked: "Ты уже ждёшь ответа: {title}, {time}",
    busyMore: "{busy} и ещё {n}",
    // Goes on from it in a line of its own (102 · 4.14): nothing is lost, he will choose. Over the tab itself — «здесь»; while one of the two is only a request
    // — if he is let in.
    chooseInTab: "Какое открыть, выберешь во вкладке «Занятие».",
    chooseHere: "Какое открыть, выберешь здесь.",
    chooseIfLetIn: "Если пустят, выберешь, какое открыть.",
    // His own request is sent already, and another one waits for the same hour.
    askedToo: "В это же время у тебя есть ещё просьба: {title}, {time}",
    // Who leads the next lesson, when there are three of them or more: the first one and how many besides.
    leadersMore: "{name} и\u00a0ещё\u00a0{n}",
    // Under the next lesson in the place of «Потом:», of one that goes at the same time.
    sameTime: "В это же время:",
    // «Потом: …» when more lessons of his own follow on the day it names: all of them at that very hour, or not.
    followingMore: "и ещё {n} в это время",
    followingMoreDay: "и ещё {n} в этот день",
    requestJoin: "Попроситься на занятие",
    requestDecides: "Учитель решит, пустить ли",
    // Takes the place of that line when «Отозвать просьбу» has worked.
    withdrawn: "Просьба отозвана",
    // Why there is no «PDF доски» at a lesson that is over: the site's «PDF доски нет» was taken for a fault.
    pdfEmpty: "PDF доски нет: доска осталась пустой",
    // … while the whiteboard is still open: the hour, for the site's «PDF доски появится после занятия» stood at a lesson that was over.
    pdfLater: "PDF доски будет здесь после {time}",
    // The button that opens that whiteboard.
    boardButton: "Доска · до {time}",
    // The button of one that is kept: until when.
    pdfButton: "PDF доски · до {date}",
    pdfExpired: "PDF доски хранится 7 дней, срок прошёл",
    // The picked day has neither a lesson nor a homework; the site's line speaks of «дедлайны».
    dayEmpty: "В этот день ничего нет",
    // Its button, when a lesson of his own or a homework is ahead: «Ближайшее — сегодня» led to lessons of others (Вера). Which of the
    // two it is: «Твоё ближайшее — сегодня» led to a deadline while his lesson was tomorrow (Илья).
    jumpLesson: "Твоё занятие — {date}",
    jumpHomework: "Срок ДЗ — {date}",
    // The nearest homework on top of the page: spoken before its deadline; how many more are due on its day, or are overdue as it is: a bare «и
    // ещё 1 ДЗ» did not say what it counts (Артём, round 10).
    nextDeadline: "Ближайший срок",
    deadlineMore: "и ещё {n} ДЗ в этот день",
    deadlineMoreOverdue: "и ещё {n} просрочено",
    // The name of his own part of the list with homeworks in it, and with nothing but them (102 · 4.11); of lessons alone it is the site's «Мои занятия».
    mineAndHomework: "Мои занятия и ДЗ",
    homeworkOnly: "Сроки ДЗ",
    // Spoken: ‹ of the month while the weeks before today's are folded (102 · 4.10).
    monthStart: "Показать начало месяца",
    // The fold at the end of the page: the month has lessons of others that are over too.
    pastMine: "Мои прошедшие занятия ({n})",
    // The fold of a day that is over: the lessons of others, after what was his.
    pastOthers: "Другие занятия ({n})",
    // … of today: under what is on and ahead, and under his own that are over.
    pastOthersToday: "Другие прошедшие занятия ({n})",
    // Spoken of a finished lesson whose PDF is still kept: the glyph of a file at the right of its row.
    hasPdf: "есть PDF доски",
    // The line over the month that leads to the lessons one can sign up for, under the name of that part of the list.
    toSignUp: "{title} · {n}"
  }
};

const en: typeof ru = {
  note: {
    placeholder: "A question for the teacher: what is unclear?",
    name: "A question for the teacher, No. {number}",
    seen: "The teacher sees this question",
    draft: "Your teacher will see it when you finish",
    cleared: "Question deleted",
    ownCleared: "Note deleted",
    undo: "Undo",
    own: "A note to yourself — the teacher won't see it",
    ownName: "A note to yourself, No. {number}. The teacher won't see it",
    notSeen: "Your teacher won't see this: ask at the\u00a0lesson",
    askAtLesson: "The teacher won't see this: ask on the whiteboard or in the call",
    failed: "Could not save the question.",
    queued: "Will save when online",
    retrying: "Not saved yet, retrying"
  },
  home: {
    greeting: "Hi, {name}",
    greetingNoName: "Hi",
    streakFailed: "Could not load the streak.",
    weekTitle: "Last 7 days",
    weekEmpty: "Nothing solved in 7 days",
    streakHint: "The flame counts days in a row with a new problem counted",
    keepAliveNew: "Solve a new problem — your streak stays alive",
    igniteNew: "Solve a new problem — your streak lights up",
    keepAliveAtLesson: "Solve a problem in a lesson — your streak stays alive",
    igniteAtLesson: "Solve a problem in a lesson — your streak lights up",
    progressEmpty: "Nothing solved yet",
    progressColumn: "done",
    progressTotal: "{n}\u00a0done",
    progressDone: "{done} of {total} done",
    progressUnset: "Not assigned now",
    progressHint: "Green — solved, yellow — with mistakes (counted too), red — not solved, grey — not marked.",
    progressSheetA11y: "{topic}: problems of the topic",
    starterSignUp: "Sign up for a lesson",
    openLessonsForms: [
      "You can sign up for an open lesson: there is {n} in the schedule.",
      "You can sign up for an open lesson: there are {n} in the schedule."
    ]
  },
  theory: {
    openAria: "Open the theory for “{title}”",
    downloadAria: "Download the theory file for “{title}”",
    forLesson: "for the lesson: {when}",
    restNone: "No theory for the other topics yet"
  },
  number: {
    inHomework: "Part of {homework}",
    inNamedHomework: "Part of the homework “{homework}”",
    wasInHomework: "Was in {homework}",
    wasInNamedHomework: "Was in the homework “{homework}”",
    atLesson: "Assigned at the lesson",
    nowhere: "This problem isn't in your homework now",
    nowhereMarked: "Not in your homework now: the mark is from a lesson or your teacher",
    neverSet: "Marked at a lesson or by your teacher",
    markedAtLesson: "Marked at a lesson",
    oldMarkUnsent: "The mark is from earlier work or from your teacher",
    handedInAtLesson: "Submitted at the lesson {when}",
    waitsAfterLesson: "Submitted at the lesson {when}; the teacher sets the mark",
    unclearAfterLesson: "Submitted at the lesson {when}; the solution was unclear, your teacher will check",
    redoAfterLesson: "At the lesson: solve again",
    checkReading: "AI check: loading",
    noTheory: "No theory for this topic yet"
  },
  info: {
    threshold: "Pass mark: {primary} raw = {secondary} scaled (framed)",
    level: "EGE: final school exam at 17–18, advanced maths"
  },
  schedule: {
    card: {
      teacher: "With {name}",
      teachers: "With {names}",
      assignedBadge: "Scheduled by your teacher",
      signUp: "Sign up for this lesson",
      cancel: "Leave this lesson",
      cancelStarted: "The lesson is on, you can't leave it",
      cancelConfirmTitle: "Leave this lesson?",
      cancelConfirmKeep: "Stay"
    },
    cancelConfirm: "Leave",
    cancelPending: "Leaving…",
    noteUpcoming: "Join in the Lesson tab, {minutes}\u00a0minutes before the start",
    place: "It takes place in the app, in the Lesson tab",
    ifLetIn: "If you are let in, it opens in the Lesson tab",
    ifLetInHere: "If you are let in, it opens here",
    entry: "Join in the Lesson tab {when}",
    entryHere: "Join on this page {when}",
    entryToday: "from {time}",
    entryTomorrow: "tomorrow from {time}",
    entryDate: "on {date} from {time}",
    individual: "One-to-one lesson",
    moved: "moved",
    seatsFree: "{taken} signed up, there is room for everyone",
    seatsFreeNone: "There is room for everyone",
    seatsUnlimited: "{taken} signed up, no limit on places",
    seatsUnlimitedNone: "No limit on places",
    canCancel: "You can leave until the lesson starts",
    fullWait: "If a place becomes free, “{action}” appears here",
    cancelSeat: "Another student may take your place.",
    cancelNumbers: "The problems your teacher has chosen for you will be lost.",
    cancelled: "You are no longer signed up",
    failed: {
      signUp: "You are not signed up",
      cancel: "You have not left, you are still signed up",
      requestJoin: "Request not sent",
      withdrawRequest: "Request not withdrawn"
    },
    pastOwn: "Your lesson · over",
    pastOther: "Over · you were not signed up",
    pastOwnEarly: "Your lesson · finished early",
    pastOtherEarly: "Finished early · you were not signed up",
    startedToday: "Today at {time}",
    pastAsked: "Over · your teacher did not answer the request",
    activeOther: "On now · you are not on the list",
    reminderOn: "We will remind you 10 minutes before",
    reminderAsk: "Remind me 10 minutes before lessons",
    busy: "You have another lesson at this time: {title}, {time}",
    busyAsked: "You are already waiting for an answer: {title}, {time}",
    busyMore: "{busy} and {n} more",
    chooseInTab: "You choose which one to open in the Lesson tab.",
    chooseHere: "You choose here which one to open.",
    chooseIfLetIn: "If you are let in, you choose which one to open.",
    askedToo: "At the same time you have also asked to join: {title}, {time}",
    leadersMore: "{name} and\u00a0{n}\u00a0more",
    sameTime: "At the same time:",
    followingMore: "and {n} more at this time",
    followingMoreDay: "and {n} more that day",
    requestJoin: "Ask to join the lesson",
    requestDecides: "The teacher decides whether to let you in",
    withdrawn: "Request withdrawn",
    pdfEmpty: "No board PDF: the board was left empty",
    pdfLater: "The board PDF will be here after {time}",
    boardButton: "Board · until {time}",
    pdfButton: "Whiteboard PDF · until {date}",
    pdfExpired: "The whiteboard PDF is kept for 7 days; that time is over",
    dayEmpty: "Nothing on this day",
    jumpLesson: "Your lesson — {date}",
    jumpHomework: "Homework due — {date}",
    nextDeadline: "Next deadline",
    deadlineMore: "and {n} more due that day",
    deadlineMoreOverdue: "and {n} more overdue",
    mineAndHomework: "My lessons and homework",
    homeworkOnly: "Homework deadlines",
    monthStart: "Show the start of the month",
    pastMine: "My past lessons ({n})",
    pastOthers: "Other lessons ({n})",
    pastOthersToday: "Other past lessons ({n})",
    hasPdf: "whiteboard PDF available",
    toSignUp: "{title} · {n}"
  }
};

export const student = { ru, en };
