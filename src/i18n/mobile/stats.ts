// Mobile-only strings of the statistics area (95-sync-developer §5). The site's texts stay in
// `dict.planner.statistics`; here only what the phone layout adds.
const ru = {
  // A row of the period sheet, and the button of the page while exactly these dates are chosen.
  period: { schoolYear: "Учебный год" },
  hours: {
    // The Excel file was not built or the device has nothing to hand it to.
    exportFailed: "Не удалось выгрузить файл.",
    // The same file from a sheet of figures: the lessons behind them.
    lessonsFile: "Список занятий (Excel)",
    // Spoken hint of a teacher's row: what the press opens.
    sheetAria: "Групповые и индивидуальные часы"
  },
  progress: {
    // The one caption of a topic row, only when somebody is stuck.
    topicStuck: "Застряли: {n}",
    // Over the figures of the topics: how many students are at each. It is counted over the last 30 days whatever the period of the page is, and
    // «Как считаем» calls it «Сейчас»: so does its head.
    topicCurrent: "Сейчас, за 30\u00a0дней",
    // … and at each of them in the list of the topic.
    rowCurrent: "решает"
  },
  journey: {
    openCard: "Карточка ученика"
  },
  work: {
    sortAria: "Сортировать учителей",
    // The figure of the current sort, spoken after the name: «Выдано ДЗ: 3».
    figure: "{label}: {value}"
  },
  // Names of the two figures of the last card; the site's sentences stay the spoken ones.
  footer: {
    aiRuns: "Запуски ИИ",
    bank: "Номеров в банке",
    // The site's «Банк: 87 номеров, с условием…» without the number that already stands in the box.
    bankShares: "С условием {conditionPercent} %, с ответом {answerPercent} %"
  }
};

const en: typeof ru = {
  period: { schoolYear: "School year" },
  hours: {
    exportFailed: "The file could not be exported.",
    lessonsFile: "List of lessons (Excel)",
    sheetAria: "Group and one-to-one hours"
  },
  progress: {
    topicStuck: "Stuck: {n}",
    topicCurrent: "Now, last 30\u00a0days",
    rowCurrent: "working on it"
  },
  journey: {
    openCard: "Student card"
  },
  work: {
    sortAria: "Sort teachers",
    figure: "{label}: {value}"
  },
  footer: {
    aiRuns: "AI runs",
    bank: "Bank problems",
    bankShares: "With a statement {conditionPercent}%, with an answer {answerPercent}%"
  }
};

export const stats = { ru, en };
