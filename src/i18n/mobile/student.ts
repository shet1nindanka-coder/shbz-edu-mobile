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
    // Under a field with text: who reads it. A consequence, not a hint.
    seen: "Учитель видит этот вопрос",
    // The field of a number that stands in none of the student's homeworks: the teacher reads the notes of homework numbers
    // alone, so this one is no question and does not promise an answer.
    own: "Заметка для себя",
    ownName: "Заметка, № {number}",
    notSeen: "Учитель видит вопросы только к номерам из ДЗ",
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
    // «Мой прогресс» without marks: one line; the site's long `studentHome.progress.empty` goes into the Hint.
    progressEmpty: "Отметок пока нет",
    // What a topic row of «Мой прогресс» opens: the sheet with the topic's numbers.
    progressSheetA11y: "{topic}: номера темы",
    // «С чего начать», the second line: where homework will be. The site names «Мои ДЗ», which the app does not have.
    starterHomework: "ДЗ выдаст учитель, оно появится в разделе «дз».",
    // «С чего начать»: the first sentence of the card. The site's one (`studentHome.starter.openLessonsForms`, «А пока
    // можно записаться…») goes on from a line that the app shows only as a Hint under it.
    openLessonsForms: [
      "Можно записаться на открытое занятие: в расписании {n} занятие.",
      "Можно записаться на открытое занятие: в расписании {n} занятия.",
      "Можно записаться на открытое занятие: в расписании {n} занятий."
    ]
  },
  theory: {
    openAria: "Открыть теорию по теме «{title}»",
    filter: "Найти тему",
    downloadAria: "Скачать файл теории по теме «{title}»"
  },
  number: {
    // Where the problem is set: the homework it belongs to, under that homework's own label («ДЗ 2 · …»).
    inHomework: "Задан в {homework}",
    // … and under a name the teacher gave it.
    inNamedHomework: "Задан в ДЗ «{homework}»",
    // The same of a homework that is done.
    wasInHomework: "Был в {homework}",
    wasInNamedHomework: "Был в ДЗ «{homework}»",
    // The lesson that is on now has it.
    atLesson: "Задан на занятии",
    // An unsolved one that is set nowhere: nothing has to be done with it.
    nowhere: "Сейчас не задан: в твоих ДЗ его нет"
  },
  schedule: {
    // The sheet of an own lesson that is ahead: where and when one goes in.
    entry: "Вход — во вкладке «Занятие», с {time}",
    individual: "Индивидуальное",
    // Two own lessons at one hour: said before one signs up, forbids nothing.
    busy: "В это время у тебя уже: {title}, {time}",
    busyMore: "{busy} и ещё {n}",
    // «Потом: …» of the overview when a second lesson goes at the same time.
    followingMore: "и ещё {n} в это время",
    requestJoin: "Попроситься на занятие",
    requestDecides: "Учитель решит, пустить ли",
    // The day the list leaves out, because it is open beside it.
    dayAbove: "{day} — выше, под календарём",
    dayBeside: "{day} — слева"
  }
};

const en: typeof ru = {
  note: {
    placeholder: "A question for the teacher: what is unclear?",
    name: "A question for the teacher, No. {number}",
    seen: "The teacher sees this question",
    own: "A note to yourself",
    ownName: "Note, No. {number}",
    notSeen: "The teacher sees questions about homework problems only",
    failed: "Could not save the question.",
    queued: "Will save when online",
    retrying: "Not saved yet, retrying"
  },
  home: {
    greeting: "Hi, {name}",
    greetingNoName: "Hi",
    streakFailed: "Could not load the streak.",
    weekTitle: "Last 7 days",
    progressEmpty: "No marks yet",
    progressSheetA11y: "{topic}: problems of the topic",
    starterHomework: "Your teacher sets the homework; it appears in “Homework”.",
    openLessonsForms: [
      "You can sign up for an open lesson: there is {n} in the schedule.",
      "You can sign up for an open lesson: there are {n} in the schedule."
    ]
  },
  theory: {
    openAria: "Open the theory for “{title}”",
    filter: "Find a topic",
    downloadAria: "Download the theory file for “{title}”"
  },
  number: {
    inHomework: "Part of {homework}",
    inNamedHomework: "Part of the homework “{homework}”",
    wasInHomework: "Was in {homework}",
    wasInNamedHomework: "Was in the homework “{homework}”",
    atLesson: "Set at the lesson",
    nowhere: "Not set now: none of your homework has it"
  },
  schedule: {
    entry: "Enter in the “Lesson” tab from {time}",
    individual: "One-to-one lesson",
    busy: "You already have at this time: {title}, {time}",
    busyMore: "{busy} and {n} more",
    followingMore: "and {n} more at this time",
    requestJoin: "Ask to join the lesson",
    requestDecides: "The teacher decides whether to let you in",
    dayAbove: "{day} — above, under the calendar",
    dayBeside: "{day} — on the left"
  }
};

export const student = { ru, en };
