// Словарь расписания открытых занятий: календарь ученика (/student/deadlines),
// расписание учителя и разработчика (/teacher/schedule), карточка занятия и форма
// создания. Обе языковые версии рядом; английская типизирована русской.
export const scheduleRu = {
  page: {
    kicker: "Расписание",
    title: "Календарь занятий"
  },
  // Секции под календарём.
  sections: {
    create: "Новое занятие",
    upcoming: "Ближайшие занятия",
    // Ученик: занятия, на которые он записан или назначен.
    mine: "Мои занятия",
    // Ученик: открытые занятия, на которые он ещё не записан (в том числе без свободных мест).
    open: "Открытые занятия"
  },
  empty: {
    staff: "В расписании пока нет занятий. Создайте первое — ученики увидят его у себя в расписании и смогут записаться.",
    studentMine: "Вы пока не записаны ни на одно занятие.",
    studentOpen: "Сейчас нет занятий, на которые можно записаться. Новые появятся здесь."
  },
  // Карточка занятия в списке и в окошке дня календаря.
  card: {
    // {date} — дата и время начала, {n} — длительность в минутах.
    when: "{date} · {n} мин",
    // Под временем начала в строке занятия.
    duration: "{n} мин",
    // Мест осталось мало — подсвечивается в строке занятия.
    seatsLeft: "Осталось мест: {n}",
    teacher: "Ведёт {name}",
    teachers: "Ведут: {names}",
    noTeacher: "Ведущий пока не назначен",
    // {taken} — записано, {capacity} — всего мест.
    seats: "Занято {taken} из {capacity}",
    seatsUnlimited: "Записано: {taken}",
    statusActive: "Идёт сейчас",
    statusFinished: "Прошло",
    enrolledBadge: "Вы записаны",
    assignedBadge: "Назначено учителем",
    fullBadge: "Мест нет",
    // Занятие уже идёт: опоздавший может попроситься, пускает учитель.
    requestBadge: "С одобрения учителя",
    requestedBadge: "Ждём ответа учителя",
    declinedBadge: "Учитель отказал",
    ownBadge: "Вы ведёте",
    privateBadge: "Не для записи",
    signUp: "Записаться",
    signingUp: "Записываем…",
    requestJoin: "Попроситься",
    requestingJoin: "Отправляем…",
    withdrawRequest: "Отозвать просьбу",
    withdrawingRequest: "Отзываем…",
    cancel: "Отменить запись",
    cancelling: "Отменяем…",
    goToLesson: "Перейти к уроку",
    lead: "Вести занятие",
    join: "Вести тоже",
    leading: "Берём…",
    release: "Отказаться",
    releasing: "Отказываемся…",
    openBoard: "Открыть доску",
    actionFailed: "Не получилось. Попробуйте ещё раз.",
    networkError: "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз."
  },
  // Доска урока открытого занятия.
  board: {
    noParticipants: "На занятие пока никто не записался. Когда ученики запишутся, здесь появятся их карточки — и можно будет собрать каждому набор задач.",
    // Просьбы опоздавших присоединиться к уже идущему занятию. {n} — сколько ждут.
    joinRequestsTitle: "Просятся на занятие · {n}",
    joinRequestsHint: "Занятие уже идёт, и эти ученики хотят присоединиться. Пущенный появится среди участников — выдайте ему номера.",
    // {time} — когда ученик попросился.
    joinRequestedAt: "Просьба в {time}",
    joinApprove: "Пустить",
    joinApproving: "Пускаем…",
    joinDecline: "Отказать",
    joinDeclining: "Отказываем…",
    joinDecisionFailed: "Не получилось. Попробуйте ещё раз.",
    joinNetworkError: "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.",
    // {label} — текущая отметка: «был», «не был», …
    attendanceAria: "Посещаемость: {label}. Нажмите, чтобы изменить",
    attendanceHint: "Посещаемость — нажмите, чтобы изменить",
    attendanceFailed: "не сохранилось",
    // Блок разработчика в «Управлении уроком»: назначить, сменить или снять ведущего.
    leaderLabel: "Ведущие",
    leaderNone: "Без ведущего",
    leaderAria: "Добавить ведущего",
    leaderAdd: "Добавить ведущего",
    leaderRemove: "Снять с занятия: {name}",
    leaderPrimary: "основной",
    leaderHint: "Ведущих может быть несколько, у всех одинаковые права на доске. Учитель видит занятие и его доску, только пока ведёт его; открытое занятие учитель может взять сам из расписания.",
    leaderSaving: "Сохраняем…",
    leaderSaved: "Сохранено",
    leaderFailed: "Не удалось изменить ведущих. Попробуйте ещё раз."
  },
  // Календарь: сетка месяца, панель выбранного дня и легенда.
  calendar: {
    today: "Сегодня",
    tomorrow: "Завтра",
    prevMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
    // {month} — «декабрь 2026».
    gridAria: "Календарь, {month}",
    // Подпись дня для экранного диктора: {date} — «2 декабря», дальше — что в этот день.
    dayAria: "{date}",
    dayAriaLessons: "занятий: {n}",
    dayAriaDeadlines: "дедлайнов: {n}",
    lessonsTitle: "Занятия",
    deadlinesTitle: "Дедлайны по ДЗ",
    dayEmpty: "В этот день занятий и дедлайнов нет.",
    dayEmptyStaff: "В этот день занятий нет.",
    // {date} — «4 декабря»: кнопка переносит к ближайшему дню с событиями.
    jumpNearest: "Ближайшее — {date}",
    legendLesson: "Есть занятие",
    legendMineStudent: "Вы записаны",
    legendMineTeacher: "Вы ведёте",
    legendDeadline: "Дедлайн ДЗ",
    legendIncomplete: "Есть невыполненные номера"
  },
  // Ученик: карточки «Следующее занятие» и «Ближайший дедлайн» над календарём.
  nextUp: {
    kickerUpcoming: "Следующее занятие",
    kickerEntry: "Вход открыт",
    kickerLive: "Идёт сейчас",
    kickerOvertime: "Время урока вышло",
    // {time} — «18:00–19:30», {date} — «чт, 4 декабря».
    whenToday: "Сегодня, {time}",
    whenTomorrow: "Завтра, {time}",
    whenDate: "{date}, {time}",
    inDays: "через {d} д {h} ч",
    inHours: "через {h} ч {m} мин",
    inMinutes: "через {m} мин",
    // {minutes} — за сколько минут до начала открывается вход.
    noteUpcoming: "Вход откроется за {minutes} мин до начала.",
    noteEntry: "Начало в {time}. Заходить можно уже сейчас.",
    noteLive: "Идёт до {time}.",
    noteOvertime: "Доделать и сдать решения можно до {time}.",
    enter: "Перейти к уроку",
    noLessonTitle: "Занятий впереди нет",
    noLessonHint: "Запишитесь на открытое занятие ниже — оно появится здесь.",
    deadlineKicker: "Ближайший дедлайн",
    deadlineOverdueKicker: "Дедлайн прошёл",
    // {date} — «4 декабря».
    deadlineDue: "до {date}",
    deadlineToday: "сегодня",
    deadlineTomorrow: "завтра",
    deadlineLeftForms: ["остался {n} день", "осталось {n} дня", "осталось {n} дней"],
    deadlineProgress: "Решено {solved} из {total}",
    noDeadlineTitle: "Несданных ДЗ нет",
    noDeadlineHint: "Когда учитель выдаст ДЗ, срок появится здесь."
  },
  // Форма создания открытого занятия.
  form: {
    hint: "Занятие появится в общем расписании. Ученики записываются сами; каждому записавшемуся вы даёте свои номера на доске урока перед началом.",
    titleLabel: "Название",
    titlePlaceholder: "Пусто — «Математика, суббота 18:00»",
    dateTimeLabel: "Дата и время",
    dateTimePlaceholder: "Выбрать дату и время",
    durationLabel: "Длительность, минут",
    capacityLabel: "Мест",
    teacherLabel: "Ведущий",
    teacherNone: "Без ведущего — учитель возьмёт сам",
    teacherAria: "Ведущий занятия",
    submit: "Создать занятие",
    cancel: "Отмена",
    creating: "Создаём…",
    dateRequired: "Укажите дату и время занятия.",
    createFailed: "Не удалось создать занятие. Попробуйте ещё раз.",
    // {title} — название созданного занятия.
    created: "Занятие «{title}» добавлено в расписание."
  }
};

export const scheduleEn: typeof scheduleRu = {
  page: {
    kicker: "Schedule",
    title: "Lesson calendar"
  },
  sections: {
    create: "New lesson",
    upcoming: "Upcoming lessons",
    mine: "My lessons",
    open: "Open lessons"
  },
  empty: {
    staff: "There are no lessons in the schedule yet. Create the first one — students will see it in their schedule and can sign up.",
    studentMine: "You have not signed up for any lessons yet.",
    studentOpen: "There are no lessons open for sign-up right now. New ones will appear here."
  },
  card: {
    when: "{date} · {n} min",
    duration: "{n} min",
    seatsLeft: "Places left: {n}",
    teacher: "Taught by {name}",
    teachers: "Taught by {names}",
    noTeacher: "No teacher assigned yet",
    seats: "{taken} of {capacity} places taken",
    seatsUnlimited: "Signed up: {taken}",
    statusActive: "In progress",
    statusFinished: "Finished",
    enrolledBadge: "You are signed up",
    assignedBadge: "Set by your teacher",
    fullBadge: "No places left",
    requestBadge: "Teacher approval needed",
    requestedBadge: "Waiting for the teacher",
    declinedBadge: "The teacher declined",
    ownBadge: "You teach this",
    privateBadge: "Not open for sign-up",
    signUp: "Sign up",
    signingUp: "Signing up…",
    requestJoin: "Ask to join",
    requestingJoin: "Sending…",
    withdrawRequest: "Withdraw request",
    withdrawingRequest: "Withdrawing…",
    cancel: "Cancel my place",
    cancelling: "Cancelling…",
    goToLesson: "Go to the lesson",
    lead: "Teach this lesson",
    join: "Teach it too",
    leading: "Taking…",
    release: "Step down",
    releasing: "Stepping down…",
    openBoard: "Open the board",
    actionFailed: "That did not work. Please try again.",
    networkError: "No connection to the server. Check your internet and try again."
  },
  board: {
    noParticipants: "No one has signed up for this lesson yet. Once students sign up, their cards appear here and you can compose a set for each of them.",
    joinRequestsTitle: "Asking to join · {n}",
    joinRequestsHint: "The lesson is already on and these students want to join. Anyone you let in appears among the participants — give them their problems.",
    joinRequestedAt: "Asked at {time}",
    joinApprove: "Let in",
    joinApproving: "Letting in…",
    joinDecline: "Decline",
    joinDeclining: "Declining…",
    joinDecisionFailed: "That did not work. Please try again.",
    joinNetworkError: "No connection to the server. Check your internet and try again.",
    attendanceAria: "Attendance: {label}. Click to change",
    attendanceHint: "Attendance — click to change",
    attendanceFailed: "not saved",
    leaderLabel: "Teachers",
    leaderNone: "No teacher",
    leaderAria: "Add a teacher",
    leaderAdd: "Add a teacher",
    leaderRemove: "Remove from the lesson: {name}",
    leaderPrimary: "main",
    leaderHint: "A lesson can have several teachers with equal rights on the board. A teacher sees the lesson and its board only while they teach it; a teacher can take an open lesson from the schedule.",
    leaderSaving: "Saving…",
    leaderSaved: "Saved",
    leaderFailed: "Could not change the teachers. Please try again."
  },
  calendar: {
    today: "Today",
    tomorrow: "Tomorrow",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    gridAria: "Calendar, {month}",
    dayAria: "{date}",
    dayAriaLessons: "lessons: {n}",
    dayAriaDeadlines: "deadlines: {n}",
    lessonsTitle: "Lessons",
    deadlinesTitle: "Homework deadlines",
    dayEmpty: "No lessons or deadlines on this day.",
    dayEmptyStaff: "No lessons on this day.",
    jumpNearest: "Nearest — {date}",
    legendLesson: "Lesson scheduled",
    legendMineStudent: "You are signed up",
    legendMineTeacher: "You teach this",
    legendDeadline: "Homework deadline",
    legendIncomplete: "Has unfinished problems"
  },
  nextUp: {
    kickerUpcoming: "Next lesson",
    kickerEntry: "Entry is open",
    kickerLive: "In progress",
    kickerOvertime: "Lesson time is up",
    whenToday: "Today, {time}",
    whenTomorrow: "Tomorrow, {time}",
    whenDate: "{date}, {time}",
    inDays: "in {d} d {h} h",
    inHours: "in {h} h {m} min",
    inMinutes: "in {m} min",
    noteUpcoming: "Entry opens {minutes} min before the start.",
    noteEntry: "Starts at {time}. You can come in now.",
    noteLive: "Runs until {time}.",
    noteOvertime: "You can finish and submit solutions until {time}.",
    enter: "Go to the lesson",
    noLessonTitle: "No lessons ahead",
    noLessonHint: "Sign up for an open lesson below — it will appear here.",
    deadlineKicker: "Nearest deadline",
    deadlineOverdueKicker: "Deadline passed",
    deadlineDue: "due {date}",
    deadlineToday: "today",
    deadlineTomorrow: "tomorrow",
    deadlineLeftForms: ["{n} day left", "{n} days left"],
    deadlineProgress: "Solved {solved} of {total}",
    noDeadlineTitle: "No homework to hand in",
    noDeadlineHint: "When your teacher assigns homework, its deadline appears here."
  },
  form: {
    hint: "The lesson appears in the shared schedule. Students sign up themselves, and you give each of them their own problems on the lesson board before it starts.",
    titleLabel: "Title",
    titlePlaceholder: "Empty — “Maths, Saturday 18:00”",
    dateTimeLabel: "Date and time",
    dateTimePlaceholder: "Pick a date and time",
    durationLabel: "Duration, minutes",
    capacityLabel: "Places",
    teacherLabel: "Teacher",
    teacherNone: "No teacher — a teacher will take it",
    teacherAria: "Lesson teacher",
    submit: "Create lesson",
    cancel: "Cancel",
    creating: "Creating…",
    dateRequired: "Enter the lesson date and time.",
    createFailed: "Could not create the lesson. Please try again.",
    created: "The lesson “{title}” was added to the schedule."
  }
};
