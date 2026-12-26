// Mobile-only strings of the teacher area (overview, students, homework review, assigning, reports).
// Site texts stay in `dict.students.*` and `dict.teacherHome`. Most of what is here is spoken, not shown:
// the screens follow the text diet (docs/design/glass-over-paper.md §1a) and keep the words they cut in
// accessibility labels.
const ru = {
  // Overview (`teacher.home`): the nearest lesson, who needs attention, everybody's progress.
  home: {
    // The student's word for the same page: «Открыть доску» led to a page that has another «Доска» on it.
    openBoard: "Перейти к занятию",
    openBoardOf: "Перейти к занятию: {title}, {when}",
    // The running lesson: until when it goes («Идёт» alone says neither how much is left nor that it is the right one).
    liveUntil: "Идёт до {time}"
  },
  // Students list (`teacher.students`): wording the site does not have, and touch wording for its "click" hints.
  students: {
    // «Открыть» of the tablet summary: its accessible name says whose card.
    openCardOf: "Открыть карточку: {name}",
    copyHint: "Нажмите, чтобы скопировать",
    empty: "Учеников пока нет",
    // A star taken off on «Избранные»: the row is a thumb's width from it, and it went without a word.
    unstarred: "Убрали из избранных: {name}",
    // Short banners above the list / on the card: the site's two-sentence notices are cut.
    created: "Ученик добавлен",
    passwordChanged: "Пароль обновлён",
    // The one line of the credentials sheet: after «Готово» the password cannot be shown again.
    passwordOnce: "Пароль виден только сейчас"
  },
  report: {
    // The PDF is generated for seconds; the site shows nothing meanwhile (the browser downloads it).
    preparing: "Готовим отчёт…",
    // Title of the file viewer and of a row of the card's "⋯" menu. The site's period buttons read «Отчёт:
    // 7 дней» · «30 дней» · «Учебный год» (one row, the word «Отчёт» once); a viewer title and a menu row
    // stand alone, so every period names the report.
    title7d: "Отчёт: 7 дней",
    title30d: "Отчёт: 30 дней",
    titleYear: "Отчёт: учебный год",
    // A report finished after the teacher left the card: it is not opened over the screen they went to,
    // it waits on the card until they open it (the same as the group screen's reports).
    ready: "Отчёт готов: {title}",
    // Spoken name of the notice's «Открыть».
    open: "Открыть отчёт"
  },
  review: {
    nothingToCheck: "Проверять нечего",
    // Titles of the PDF viewer: «ДЗ 1 · Тема · Задания» (the menu's own «Задания (PDF)» would say PDF twice).
    tasks: "Задания",
    answers: "Ответы",
    // The first row of «ДЗ» when the solutions that wait are not in a homework but on a lesson: it opens that lesson.
    lessonWaits: "Номера с занятия ждут отметки",
    // A status group has no visible caption on a phone; this is its accessible name.
    statusAria: "Статус номера {n}",
    // The site's review tab hides the statement; on a phone it opens on demand under the number. Spoken
    // in place of the dash shown for a missing statement / answer.
    noCondition: "Условие для этого номера не добавлено.",
    noAnswer: "Ответ для этого номера не добавлен.",
    // Accessible names of the per-number buttons: in a list of numbers each one names its number.
    showConditionOf: "Условие и ответ № {n}",
    hideConditionOf: "Скрыть условие и ответ № {n}",
    historyOf: "История статуса № {n}",
  },
  // Student card (`teacher.student.*`): chrome the site does not have.
  card: {
    // The tab with the student's homework, by what it holds: «Проверка · 9» read as nine to check, and the tab said that there
    // is nothing to check. Spoken it is still «Проверка ДЗ».
    homeworkTab: "ДЗ",
    homeworkTabCount: "ДЗ · {n}",
    // Under the bar of a topic: the words of the bar's colours, then how many numbers there are.
    countsOf: "{counts} · из {total}",
    expand: "Развернуть: {title}",
    collapse: "Свернуть: {title}",
    // «Открыть» repeats on every lesson card: its accessible name says which lesson.
    openLessonOf: "Открыть занятие: {title}, {meta}"
  },
  assign: {
    titleSheet: "Название ДЗ",
    // The pencil button is lit once a title is typed: its accessible name carries the title.
    titleSheetOf: "Название ДЗ: {title}",
    noNumbers: "Нет номеров",
    // The answer to «Выдать», over the emptied form: how much and until when — the teacher checks that he issued the right thing.
    issuedForms: ["ДЗ выдано: {n} номер, до {when}", "ДЗ выдано: {n} номера, до {when}", "ДЗ выдано: {n} номеров, до {when}"],
    // The numbers that cannot be issued again, folded under those that can.
    counted: "Уже засчитаны ({n})",
    allCounted: "Все номера темы уже засчитаны",
    drafts: "Черновики ДЗ ({n})"
  },
  // Texts the MOCK writes in place of the model (the AI summary of «Об ученике», the result of an AI edit).
  // The gendered sentences follow `guessNameGender` like the site's prompt (`studentGender`): `unknown` is
  // built without a grammatical gender.
  portraitScript: {
    topics: "{name} сейчас решает темы: {topics}.",
    topicsNone: {
      male: "{name} пока решил немного номеров.",
      female: "{name} пока решила немного номеров.",
      unknown: "Решённых номеров пока немного."
    },
    clean: "Верно решает {percent}% отмеченных номеров.",
    mistakes: "Чаще всего {kinds}.",
    noMistakes: "Повторяющихся ошибок в ДЗ за месяц нет.",
    activeDays: {
      male: "Занимался в {n} из последних 30 дней.",
      female: "Занималась в {n} из последних 30 дней.",
      unknown: "Дней с занятиями за последние 30: {n}."
    },
    overdueForms: ["Просрочено ДЗ: {n}.", "Просрочено ДЗ: {n}.", "Просрочено ДЗ: {n}."]
  },
  aiEditScript: {
    summary: "Убрано номеров: {removed}, добавлено: {added}."
  },
  lessons: {
    bankLoading: "Загружаем номера…",
    bankFailed: "Не удалось загрузить номера. Попробуйте ещё раз.",
    emptySet: "Набор пуст"
  }
};

const en: typeof ru = {
  home: {
    openBoard: "Go to the lesson",
    openBoardOf: "Go to the lesson: {title}, {when}",
    liveUntil: "In progress until {time}"
  },
  students: {
    openCardOf: "Open the card: {name}",
    copyHint: "Tap to copy",
    empty: "No students yet",
    unstarred: "Removed from favourites: {name}",
    created: "Student added",
    passwordChanged: "Password updated",
    passwordOnce: "The password is shown only now"
  },
  report: {
    preparing: "Preparing the report…",
    title7d: "Report: 7 days",
    title30d: "Report: 30 days",
    titleYear: "Report: school year",
    ready: "The report is ready: {title}",
    open: "Open the report"
  },
  review: {
    nothingToCheck: "Nothing to check",
    tasks: "Tasks",
    answers: "Answers",
    lessonWaits: "Lesson problems to mark",
    statusAria: "Status of problem {n}",
    noCondition: "No statement has been added for this problem.",
    noAnswer: "No answer has been added for this problem.",
    showConditionOf: "Statement and answer of problem {n}",
    hideConditionOf: "Hide the statement and answer of problem {n}",
    historyOf: "Status history of problem {n}",
  },
  card: {
    homeworkTab: "Homework",
    homeworkTabCount: "Homework · {n}",
    countsOf: "{counts} · of {total}",
    expand: "Expand: {title}",
    collapse: "Collapse: {title}",
    openLessonOf: "Open lesson: {title}, {meta}"
  },
  assign: {
    titleSheet: "Homework title",
    titleSheetOf: "Homework title: {title}",
    noNumbers: "No problems",
    issuedForms: ["Homework issued: {n} problem, due {when}", "Homework issued: {n} problems, due {when}"],
    counted: "Already counted ({n})",
    allCounted: "Every problem of the topic is counted",
    drafts: "Homework drafts ({n})"
  },
  portraitScript: {
    topics: "{name} is working on: {topics}.",
    topicsNone: {
      male: "{name} has solved only a few problems so far.",
      female: "{name} has solved only a few problems so far.",
      unknown: "Only a few problems solved so far."
    },
    clean: "Solves {percent}% of the marked problems correctly.",
    mistakes: "Most often {kinds}.",
    noMistakes: "No recurring homework mistakes this month.",
    activeDays: {
      male: "Practised on {n} of the last 30 days.",
      female: "Practised on {n} of the last 30 days.",
      unknown: "Days with practice in the last 30: {n}."
    },
    overdueForms: ["Overdue homework: {n}.", "Overdue homework: {n}."]
  },
  aiEditScript: {
    summary: "Problems removed: {removed}, added: {added}."
  },
  lessons: {
    bankLoading: "Loading problems…",
    bankFailed: "Could not load the problems. Please try again.",
    emptySet: "The set is empty"
  }
};

export const teacher = { ru, en };
