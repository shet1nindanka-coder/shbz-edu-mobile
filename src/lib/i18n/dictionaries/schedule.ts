// Словарь расписания открытых занятий: календарь ученика (/student/deadlines),
// расписание учителя и разработчика (/teacher/schedule), карточка занятия и форма
// создания. Обе языковые версии рядом; английская типизирована русской.
export const scheduleRu = {
  page: {
    title: "Расписание"
  },
  // Секции под календарём.
  sections: {
    upcoming: "Ближайшие занятия",
    // Части списка внутри одной плашки: свои занятия и остальные (`scheduleListParts`). «Открытые» — когда
    // записаться или вести уже нельзя ни одно.
    mine: "Мои занятия",
    open: "Открытые занятия",
    canSignUp: "Можно записаться",
    canLead: "Можно вести",
    // Подсказки под «Можно записаться» и «Можно вести»: чем кончится нажатие.
    canSignUpHint: "Записаться можно до начала. Если занятие уже идёт, попросись — решит учитель.",
    canLeadHint: "Вы станете ведущим, и вам откроется доска занятия. Отказаться можно до начала."
  },
  empty: {
    // Создаётся занятие в «Занятиях»: карточки «Составить занятие» в расписании нет (24.12.2026).
    staff: "В расписании пока нет занятий. Занятие создаётся в разделе «Занятия» — открытое ученики увидят у себя в расписании и смогут записаться.",
    // Занятия уже были: «пока нет» под календарём, полным прошедших, звучало неверно.
    staffNoneAhead: "Впереди занятий нет.",
    // «Впереди»: у ученика могли быть занятия, которые уже прошли (QA 10.12.2026).
    student: "Впереди занятий нет. Открытые, на которые можно записаться самому, появятся здесь."
  },
  // Карточка занятия в списке и в панели дня календаря.
  card: {
    // Под временем начала в строке занятия.
    duration: "{n} мин",
    // Мест осталось мало — подсвечивается в строке занятия.
    seatsLeft: "Осталось мест: {n}",
    teacher: "Ведёт {name}",
    teachers: "Ведут: {names}",
    // Остальные ведущие своего занятия учителя.
    coTeachers: "Вместе с вами: {names}",
    noTeacher: "Ведущий пока не назначен",
    // {taken} — записано, {capacity} — всего мест.
    seats: "Занято {taken} из {capacity}",
    seatsUnlimited: "Записано: {taken}",
    // Ученику, когда мест на занятии больше, чем в видеозвонке: до записи, а не на входе. Без ui-hint.
    callSeatsForms: [
      "В видеозвонок помещается {n} ученик, место занимает тот, кто вошёл раньше",
      "В видеозвонок помещаются {n} ученика, место занимает тот, кто вошёл раньше",
      "В видеозвонок помещаются {n} учеников, место занимает тот, кто вошёл раньше"
    ],
    statusActive: "Идёт сейчас",
    statusFinished: "Прошло",
    // Ученику — на «ты» (решение владельца 09.12.2026); «записан(а)» не пишем.
    enrolledBadge: "Ты в списке",
    assignedBadge: "Назначено учителем",
    fullBadge: "Мест нет",
    // Занятие уже идёт: опоздавший может попроситься, пускает учитель.
    requestBadge: "С одобрения учителя",
    requestedBadge: "Ждём ответа учителя",
    declinedBadge: "Учитель отказал",
    privateBadge: "Не для записи",
    signUp: "Записаться",
    signingUp: "Записываем…",
    requestJoin: "Попроситься",
    requestingJoin: "Отправляем…",
    withdrawRequest: "Отозвать просьбу",
    cancel: "Отменить запись",
    // Чего сейчас нельзя — серым и с причиной: у ведущего это пункты «⋯», у ученика — кнопка «Отменить запись».
    // Коротко, до ~35 знаков: пункт меню — одна строка, на телефоне длинная причина обрезалась бы.
    // boardPdfNone — без «не сохранился»: в первый час после занятия PDF ещё только собирается.
    cancelStarted: "Запись не отменить: занятие идёт",
    cancelAssigned: "Отменить может только учитель",
    releaseStarted: "Отказаться можно до начала",
    boardPdfLater: "PDF доски появится после занятия",
    boardPdfNone: "PDF доски нет",
    cancelConfirmTitle: "Отменить запись?",
    cancelConfirmText: "Место на занятии «{title}» освободится, и его может занять другой ученик.",
    cancelConfirmKeep: "Не отменять",
    goToLesson: "Перейти к занятию",
    lead: "Вести занятие",
    join: "Вести тоже",
    leading: "Берём…",
    release: "Отказаться",
    releaseConfirmTitle: "Отказаться от занятия?",
    // {when} — «завтра, 18:00».
    releaseConfirmText: "«{title}», {when}. Вы перестанете его вести.",
    releaseConfirmSignups: "Записались: {n}.",
    releaseConfirmAlone: "Других ведущих нет — занятие останется без учителя.",
    openBoard: "Открыть доску",
    // Строку видят и ученики, и учителя — без обращения на «вы» / «ты».
    actionFailed: "Не получилось — нужно попробовать ещё раз.",
    networkError: "Нет связи с сервером — нужно проверить интернет и попробовать ещё раз."
  },
  // Доска урока открытого занятия.
  board: {
    noParticipants: "На занятие пока никто не записался. Когда ученики запишутся, здесь появятся их карточки — и можно будет собрать каждому набор задач.",
    // Просьбы опоздавших присоединиться к уже идущему занятию. {n} — сколько ждут.
    joinRequestsTitle: "Просятся на занятие · {n}",
    joinRequestsHint: "Пущенный появится среди участников — выдайте ему номера.",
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
    // {order} — отметки по кругу, в роде ученика: «был → опоздал → …».
    attendanceOrder: "Нажмите на отметку у имени, чтобы изменить посещаемость: {order}.",
    // {minutes} — за сколько до начала открывается занятие (LESSON_OPEN_BEFORE_MS).
    beforeStart: "Ученик увидит номера за {minutes} минут до начала. С этого же времени можно ставить итоги.",
    // Блок разработчика в «Управлении уроком»: назначить, сменить или снять ведущего.
    leaderLabel: "Ведущие",
    leaderNone: "Без ведущего",
    leaderAria: "Добавить ведущего",
    leaderAdd: "Добавить ведущего",
    leaderRemove: "Снять с занятия: {name}",
    leaderPrimary: "основной",
    // Занятие создал и ведёт сам разработчик.
    leaderDeveloper: "разработчик",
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
    // Заголовок выбранного дня, когда над ним стоит «Сегодня» / «Завтра»: «9 декабря, среда».
    // В en порядок свой (en-GB): «Wednesday 9 December» (QA 09.12.2026, цикл 7).
    dayWithWeekday: "{date}, {weekday}",
    // {month} — «декабрь 2026».
    gridAria: "Календарь, {month}",
    // Подпись дня для экранного диктора: «2 декабря», дальше — что в этот день.
    dayAriaLessons: "занятий: {n}",
    dayAriaDeadlines: "дедлайнов: {n}",
    lessonsTitle: "Занятия",
    deadlinesTitle: "Дедлайны по ДЗ",
    dayEmpty: "В этот день занятий и дедлайнов нет.",
    dayEmptyStaff: "В этот день занятий нет.",
    // Разработчик: занятия выбранного дня ещё едут с сервера.
    dayLoading: "Загружаем занятия…",
    // {date} — «4 декабря»: кнопка переносит к ближайшему дню с событиями.
    jumpNearest: "Ближайшее — {date}",
    legendLesson: "Есть занятие",
    // Своё занятие ученика: и открытое, на которое он записался, и индивидуальный урок от учителя.
    legendMineStudent: "Твоё занятие",
    legendMineTeacher: "Вы ведёте",
    // Ромбик этого цвета стоит только у дедлайна, где всё сделано; несделанное — следующая строка.
    legendDeadline: "Дедлайн ДЗ, всё сделано",
    legendHandedIn: "Сдано, ждёт проверки",
    legendIncomplete: "Есть невыполненные номера",
    // Экранному диктору при выборе дня (стрелками или нажатием): {day} — подпись дня.
    selectedAnnounce: "Выбрано: {day}",
  },
  // Ученик: карточки «Следующее занятие» и «Ближайший дедлайн» над календарём.
  nextUp: {
    kickerUpcoming: "Следующее занятие",
    kickerEntry: "Вход открыт",
    kickerLive: "Идёт сейчас",
    kickerOvertime: "Время занятия вышло",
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
    noteOvertime: "Доделать и сдать решения можно до {time}.",
    // Тема занятия ученика (тема урока и темы его набора) — без номеров (QA 09.12.2026).
    topicOne: "Тема: {topics}",
    topicsMany: "Темы: {topics}",
    // Второе занятие на главной, если оно меньше чем через неделю: «Потом: Математика, пятница 17:00 — завтра, 17:00–18:00».
    followingLabel: "Потом:",
    following: "{title} — {when}",
    enter: "Перейти к занятию",
    noLessonTitle: "Занятий впереди нет",
    noLessonHint: "Запишись на открытое занятие ниже — оно появится здесь.",
    // Открытых занятий сейчас тоже нет.
    noLessonNoOpenHint: "Когда появятся открытые занятия, на них можно будет записаться на этой странице.",
    deadlineKicker: "Ближайший дедлайн",
    deadlineOverdueKicker: "Дедлайн прошёл",
    // {date} — «4 декабря».
    deadlineDue: "до {date}",
    deadlineToday: "сегодня",
    deadlineTomorrow: "завтра",
    deadlineLeftForms: ["остался {n} день", "осталось {n} дня", "осталось {n} дней"],
    // Тот же счёт и то же слово, что у карточки ДЗ («Выполнено 2 из 3»): зелёные и жёлтые. «Решено»
    // здесь спорило с «Моим прогрессом», где «решено» — только зелёные (QA 09.12.2026, цикл 7).
    deadlineProgress: "Выполнено {solved} из {total}",
    noDeadlineTitle: "Несданных ДЗ нет",
    // ДЗ не выдавали ни разу — «несданных нет» звучало бы как похвала (решение владельца 09.12.2026).
    noHomeworkYetTitle: "ДЗ пока не выдавали",
    noDeadlineHint: "Когда учитель выдаст ДЗ, срок появится здесь."
  },
  // Форма создания открытого занятия.
  form: {
    capacityLabel: "Мест",
    // Под полем «Мест», когда их больше, чем помещается в звонок. О последствиях, поэтому без ui-hint.
    callSeatsForms: [
      "В видеозвонок помещается {n} ученик",
      "В видеозвонок помещаются {n} ученика",
      "В видеозвонок помещаются {n} учеников"
    ],
    teacherLabel: "Ведущий",
    teacherNone: "Без ведущего — учитель возьмёт сам",
    teacherAria: "Ведущий занятия",
    submit: "Создать открытое занятие",
    creating: "Создаём…",
    createFailed: "Не удалось создать занятие. Попробуйте ещё раз."
  }
};

export const scheduleEn: typeof scheduleRu = {
  page: {
    title: "Schedule"
  },
  sections: {
    upcoming: "Upcoming lessons",
    open: "Open lessons",
    mine: "My lessons",
    canSignUp: "Open for sign-up",
    canLead: "Available to teach",
    canSignUpHint: "You can sign up before the start. If the lesson is already on, ask to join — the teacher decides.",
    canLeadHint: "You become a teacher of the lesson and get its board. You can step down before the start."
  },
  empty: {
    staff: "There are no lessons in the schedule yet. Lessons are created in the Lessons section — students will see an open one in their schedule and can sign up.",
    staffNoneAhead: "No lessons ahead.",
    student: "No lessons ahead. Open lessons you can sign up for yourself will appear here."
  },
  card: {
    duration: "{n} min",
    seatsLeft: "Places left: {n}",
    teacher: "Taught by {name}",
    teachers: "Taught by {names}",
    coTeachers: "With you: {names}",
    noTeacher: "No teacher assigned yet",
    seats: "{taken} of {capacity} places taken",
    seatsUnlimited: "Signed up: {taken}",
    callSeatsForms: [
      "The video call has room for {n} student; the place goes to whoever joins first",
      "The video call has room for {n} students; places go to whoever joins first"
    ],
    statusActive: "In progress",
    statusFinished: "Finished",
    enrolledBadge: "You are signed up",
    assignedBadge: "Set by your teacher",
    fullBadge: "No places left",
    requestBadge: "Teacher approval needed",
    requestedBadge: "Waiting for the teacher",
    declinedBadge: "The teacher declined",
    privateBadge: "Not open for sign-up",
    signUp: "Sign up",
    signingUp: "Signing up…",
    requestJoin: "Ask to join",
    requestingJoin: "Sending…",
    withdrawRequest: "Withdraw request",
    cancel: "Cancel my place",
    cancelStarted: "Lesson in progress — can't cancel",
    cancelAssigned: "Only your teacher can cancel",
    releaseStarted: "Can't step down once it has started",
    boardPdfLater: "Whiteboard PDF: after the lesson",
    boardPdfNone: "No whiteboard PDF",
    cancelConfirmTitle: "Cancel your place?",
    cancelConfirmText: "Your place in “{title}” will be freed up, and another student may take it.",
    cancelConfirmKeep: "Keep my place",
    goToLesson: "Go to the lesson",
    lead: "Teach this lesson",
    join: "Teach it too",
    leading: "Taking…",
    release: "Step down",
    releaseConfirmTitle: "Step down from the lesson?",
    releaseConfirmText: "“{title}”, {when}. You will no longer teach it.",
    releaseConfirmSignups: "Signed up: {n}.",
    releaseConfirmAlone: "It has no other teachers, so it will be left without one.",
    openBoard: "Open board",
    actionFailed: "That did not work. Please try again.",
    networkError: "No connection to the server. Check your internet and try again."
  },
  board: {
    noParticipants: "No one has signed up for this lesson yet. Once students sign up, their cards appear here and you can compose a set for each of them.",
    joinRequestsTitle: "Asking to join · {n}",
    joinRequestsHint: "Anyone you let in appears among the participants — give them their problems.",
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
    attendanceOrder: "Click the mark next to the name to change attendance: {order}.",
    beforeStart: "The student sees the problems {minutes} minutes before the start. Results can be marked from then on.",
    leaderLabel: "Teachers",
    leaderNone: "No teacher",
    leaderAria: "Add a teacher",
    leaderAdd: "Add a teacher",
    leaderRemove: "Remove from the lesson: {name}",
    leaderPrimary: "main",
    leaderDeveloper: "developer",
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
    dayWithWeekday: "{weekday} {date}",
    gridAria: "Calendar, {month}",
    dayAriaLessons: "lessons: {n}",
    dayAriaDeadlines: "deadlines: {n}",
    lessonsTitle: "Lessons",
    deadlinesTitle: "Homework deadlines",
    dayEmpty: "No lessons or deadlines on this day.",
    dayEmptyStaff: "No lessons on this day.",
    dayLoading: "Loading lessons…",
    jumpNearest: "Nearest — {date}",
    legendLesson: "Lesson scheduled",
    legendMineStudent: "Your lesson",
    legendMineTeacher: "You teach this",
    legendDeadline: "Homework deadline, all done",
    legendHandedIn: "Handed in, awaiting a check",
    legendIncomplete: "Has unfinished problems",
    selectedAnnounce: "Selected: {day}",
  },
  nextUp: {
    kickerUpcoming: "Next lesson",
    kickerEntry: "Open to join",
    kickerLive: "In progress",
    kickerOvertime: "Lesson time is up",
    whenToday: "Today, {time}",
    whenTomorrow: "Tomorrow, {time}",
    whenDate: "{date}, {time}",
    inDays: "in {d} d {h} h",
    inHours: "in {h} h {m} min",
    inMinutes: "in {m} min",
    noteUpcoming: "You can join {minutes} min before the start.",
    noteEntry: "Starts at {time}. You can join now.",
    noteOvertime: "You can finish and submit solutions until {time}.",
    topicOne: "Topic: {topics}",
    topicsMany: "Topics: {topics}",
    followingLabel: "Then:",
    following: "{title} — {when}",
    enter: "Go to the lesson",
    noLessonTitle: "No lessons ahead",
    noLessonHint: "Sign up for an open lesson below — it will appear here.",
    noLessonNoOpenHint: "When open lessons appear, you can sign up for them on this page.",
    deadlineKicker: "Nearest deadline",
    deadlineOverdueKicker: "Deadline passed",
    deadlineDue: "Due {date}",
    deadlineToday: "today",
    deadlineTomorrow: "tomorrow",
    deadlineLeftForms: ["{n} day left", "{n} days left"],
    deadlineProgress: "{solved} of {total} done",
    noDeadlineTitle: "No homework to hand in",
    noHomeworkYetTitle: "No homework assigned yet",
    noDeadlineHint: "When your teacher assigns homework, its deadline appears here."
  },
  form: {
    capacityLabel: "Places",
    callSeatsForms: ["The video call has room for {n} student", "The video call has room for {n} students"],
    teacherLabel: "Teacher",
    teacherNone: "No teacher yet — any teacher can take it",
    teacherAria: "Lesson teacher",
    submit: "Create open lesson",
    creating: "Creating…",
    createFailed: "Could not create the lesson. Please try again."
  }
};
