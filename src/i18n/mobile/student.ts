// Mobile-only strings of the student area (home, theory, homework, live lesson, deadlines, info).
// Site texts stay in `dict.student.*`; here are native replacements for web-only wording
// (docs/spec/09-data-i18n-math.md §3.5) and strings the site does not have.
//
// The text diet (docs/design/glass-over-paper.md §1a): a string here is one or two words, a figure's
// name, or an accessible name that says what the screen shows without words. No sentences for the eye.
const ru = {
  note: {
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
};

const en: typeof ru = {
  note: {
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
};

export const student = { ru, en };
