// Mobile-only strings of the teacher area (overview, students, homework review, assigning, reports).
// Site texts stay in `dict.students.*` and `dict.teacherHome`. Most of what is here is spoken, not shown:
// the screens follow the text diet (docs/design/glass-over-paper.md §1a) and keep the words they cut in
// accessibility labels.
const ru = {
  // Overview (`teacher.home`): the nearest lesson, who needs attention, everybody's progress.
  home: {
    // The lesson card: when the nearest lesson is («Сегодня в 17:00») under / over its title.
    lessonNow: "Идёт сейчас",
    lessonToday: "Сегодня в {time}",
    lessonTomorrow: "Завтра в {time}",
    lessonOn: "{date} в {time}",
    // Spoken: «Сегодня в 17:00 · 11А» — the when-line with the group or the only student of the lesson.
    lessonWith: "{when} · {who}",
    openBoard: "Открыть доску",
    openBoardOf: "Открыть доску: {title}, {when}",
    upcoming: "Ближайшие занятия",
  },
  // Students list (`teacher.students`): wording the site does not have, and touch wording for its "click" hints.
  students: {
    // The site shows three buttons per row; a phone row has one "⋯" that opens them in a sheet.
    actionsFor: "Действия: {name}",
    // «Открыть» of the tablet summary: its accessible name says whose card.
    openCardOf: "Открыть карточку: {name}",
    copyHint: "Нажмите, чтобы скопировать",
    empty: "Учеников пока нет",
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
    // Spoken name of the red counter of a homework: «5 номеров ждут проверки».
    toCheckForms: ["{n} номер ждёт проверки", "{n} номера ждут проверки", "{n} номеров ждут проверки"],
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
    expand: "Развернуть: {title}",
    collapse: "Свернуть: {title}",
    // «Открыть» repeats on every lesson card: its accessible name says which lesson.
    openLessonOf: "Открыть занятие: {title}, {meta}"
  },
  assign: {
    titleSheet: "Название ДЗ",
    // The pencil button is lit once a title is typed: its accessible name carries the title.
    titleSheetOf: "Название ДЗ: {title}",
    assigned: "ДЗ выдано",
    // Footnote of a number that already sits in a homework with a deadline.
    inHomework: "уже в ДЗ",
    noNumbers: "Нет номеров",
    conditionsFailed: "Условия не загрузились"
  },
  // Texts the MOCK writes in place of the model (the AI summary of «Об ученике», the result of an AI edit).
  portraitScript: {
    topics: "{name} сейчас решает темы: {topics}.",
    topicsNone: "{name} пока решил немного номеров.",
    clean: "Верно решает {percent}% отмеченных номеров.",
    mistakes: "Чаще всего {kinds}.",
    noMistakes: "Повторяющихся ошибок в ДЗ за месяц нет.",
    activeDays: "Занимался в {n} из последних 30 дней.",
    overdueForms: ["Одно ДЗ просрочено.", "Просрочено ДЗ: {n}.", "Просрочено ДЗ: {n}."]
  },
  aiEditScript: {
    summary: "Убрано номеров: {removed}, добавлено: {added}."
  },
  lessons: {
    bankLoading: "Загружаем номера…",
    bankFailed: "Не удалось загрузить номера. Попробуйте ещё раз.",
    noFreeNumbers: "Все уже в наборе",
    pickTopicFirst: "Сначала выберите тему",
    emptySet: "Набор пуст"
  }
};

const en: typeof ru = {
  home: {
    lessonNow: "On now",
    lessonToday: "Today at {time}",
    lessonTomorrow: "Tomorrow at {time}",
    lessonOn: "{date} at {time}",
    lessonWith: "{when} · {who}",
    openBoard: "Open the board",
    openBoardOf: "Open the board: {title}, {when}",
    upcoming: "Upcoming lessons",
  },
  students: {
    actionsFor: "Actions: {name}",
    openCardOf: "Open the card: {name}",
    copyHint: "Tap to copy",
    empty: "No students yet",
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
    toCheckForms: ["{n} problem to check", "{n} problems to check"],
    statusAria: "Status of problem {n}",
    noCondition: "No statement has been added for this problem.",
    noAnswer: "No answer has been added for this problem.",
    showConditionOf: "Statement and answer of problem {n}",
    hideConditionOf: "Hide the statement and answer of problem {n}",
    historyOf: "Status history of problem {n}",
  },
  card: {
    expand: "Expand: {title}",
    collapse: "Collapse: {title}",
    openLessonOf: "Open lesson: {title}, {meta}"
  },
  assign: {
    titleSheet: "Homework title",
    titleSheetOf: "Homework title: {title}",
    assigned: "Homework assigned",
    inHomework: "already assigned",
    noNumbers: "No problems",
    conditionsFailed: "The statements did not load"
  },
  portraitScript: {
    topics: "{name} is working on: {topics}.",
    topicsNone: "{name} has solved only a few problems so far.",
    clean: "Solves {percent}% of the marked problems correctly.",
    mistakes: "Most often {kinds}.",
    noMistakes: "No recurring homework mistakes this month.",
    activeDays: "Practised on {n} of the last 30 days.",
    overdueForms: ["One homework is overdue.", "Overdue homework: {n}."]
  },
  aiEditScript: {
    summary: "Problems removed: {removed}, added: {added}."
  },
  lessons: {
    bankLoading: "Loading problems…",
    bankFailed: "Could not load the problems. Please try again.",
    noFreeNumbers: "All are in the set already",
    pickTopicFirst: "Pick a topic first",
    emptySet: "The set is empty"
  }
};

export const teacher = { ru, en };
