// Mobile-only strings of the statistics area (93-sync-developer §5). The site's texts stay in
// `dict.planner.statistics`; here only what the phone layout adds: the two-word names of the pulse figures
// (design doc §1a — the site's full label stays the spoken one), the sheet and sort controls.
const ru = {
  pulse: {
    // Two words of the site's label (`pulse.*.label` without «{span}»).
    short: {
      active: "Занимались",
      sent: "ДЗ с фото",
      checked: "Проверено ДЗ",
      lessons: "Проведено занятий"
    },
    // The card opens a sheet with the site's note («Что считается» on the site).
    openAria: "{label}: подробнее"
  },
  teachers: {
    sortAria: "Сортировать учителей",
    // The figure of the current sort, spoken after the name: «Занятий: 3».
    figure: "{label}: {value}"
  },
  risk: {
    // The reasons a row does not show (one caption per row; all of them are on the card it opens).
    moreReasons: "+{n}"
  },
  // Names of the two figures of «ИИ и банк номеров»; the site's sentences stay the spoken ones.
  footer: {
    aiRuns: "Запуски ИИ",
    bank: "Номеров в банке"
  },
  strip: {
    // Title of the sheet with the slots of the monitor's availability strip (developer, §3.5.2).
    slotsTitle: "Проверки доступности"
  }
};

const en: typeof ru = {
  pulse: {
    short: {
      active: "Studied",
      sent: "Solution photos",
      checked: "Homework checked",
      lessons: "Lessons held"
    },
    openAria: "{label}: details"
  },
  teachers: {
    sortAria: "Sort teachers",
    figure: "{label}: {value}"
  },
  risk: {
    moreReasons: "+{n}"
  },
  footer: {
    aiRuns: "AI runs",
    bank: "Problems in the bank"
  },
  strip: {
    slotsTitle: "Availability checks"
  }
};

export const stats = { ru, en };
