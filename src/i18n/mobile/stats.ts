// Mobile-only strings of the statistics area (95-sync-developer §5). The site's texts stay in
// `dict.planner.statistics`; here only what the phone layout adds.
const ru = {
  hours: {
    // The Excel file was not built or the device has nothing to hand it to.
    exportFailed: "Не удалось выгрузить файл.",
    // Spoken hint of a teacher's row: what the press opens.
    sheetAria: "Групповые и индивидуальные часы"
  },
  progress: {
    // The one caption of a topic row, only when somebody is stuck.
    topicStuck: "Застряли: {n}"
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
  hours: {
    exportFailed: "The file could not be exported.",
    sheetAria: "Group and one-to-one hours"
  },
  progress: {
    topicStuck: "Stuck: {n}"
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
