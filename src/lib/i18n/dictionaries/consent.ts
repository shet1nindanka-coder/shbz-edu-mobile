// Согласие на обработку данных ученика (lib/legal/consent.ts): окно ученика при первой проверке нейросетью, страница родителя
// по личной ссылке /s/[token], строки и сообщения учителя. Полный текст согласия — документ на русском
// (lib/legal/documents/consent.ts).
export const consentRu = {
  // Окно ученика (components/student-ai-consent.tsx). С чем он соглашается: правка what, data и pledge — вместе с новой датой
  // CONSENT_VERSION (сторожит tests/consent.test.ts).
  student: {
    title: "Проверка нейросетью",
    what: "За минуту она находит в решении ошибки и признаки списывания, а учителю помогает подобрать тебе задачи и коротко описать, как идёт учёба. Отметку по проверке ставит платформа, учитель может её изменить.",
    data: "Для этого фото решений, снимки доски, отметки, ошибки, посещаемость и заметки учителей уходят через сервис ProxyAPI и серверы в Европе в США, компании OpenAI. Она обещает не обучать на них свои модели. Имя не передаём, но лист уходит как есть: не подписывай его.",
    // {operator} — школа, с ИНН, если он вписан (operatorInPledge); {fullText} — ссылка на документ, слова из form.fullText.
    pledge:
      "Мне есть 14 лет, и я разрешаю {operator} обрабатывать мои данные, как описано выше и в {fullText}. Передумать можно в настройках.",
    // Кнопки одинаковые: согласие — свободный выбор.
    allow: "Разрешаю, мне есть 14 лет",
    decline: "Без нейросети, проверит учитель",
    failed: "Ответ не записался. Попробуй ещё раз.",
    close: "Закрыть",
    // Настройки и ДЗ: передумать.
    turnOn: "Включить проверку нейросетью",
    turnOff: "Выключить проверку нейросетью",
    turnOffTitle: "Выключить проверку нейросетью?",
    turnOffEffect: "Решения будет проверять учитель, остальное не изменится. Включить обратно можно в любой день.",
    turnOffErased:
      "Не включишь за неделю — сотрём резюме и пояснения нейросети, её служебный разбор ошибок и пометки о списывании. Отметки и комментарии к решениям останутся.",
    turnOffSent: "Решения, отправленные нейросети раньше, получатели удаляют сами, обычно за 30 дней.",
    turnOffKeep: "Оставить",
    turningOff: "Выключаем…"
  },
  // Страница родителя: с чем он соглашается. Правка data, ai и pledge — тоже с новой датой CONSENT_VERSION.
  form: {
    title: "Согласие на обработку данных",
    // {fullText} во фразе над кнопками — ссылка на документ: соглашаются и с тем, что выше, и с полным текстом.
    fullText: "полном тексте согласия",
    operatorWithInn: "{operator}, ИНН {inn},",
    // Смена ответа: {choice} — aiYes или aiNo.
    now: "Сейчас. {choice}",
    current: "сейчас так",
    answeredBy: "Отвечает {name}",
    someoneElse: "Отвечает другой человек",
    terms: "Прочитать условия ещё раз",
    parent: {
      data: "Для занятий на учебной платформе школа собирает, хранит и использует имя и логин ребёнка, задания, фото решений, отметки, расписание, посещаемость и заметки учителей об учёбе. На видеозанятиях ребёнка видят и слышат учитель и другие ученики, записи нет. Данные лежат в России, в облаке Яндекса.",
      aiTitle: "Проверка нейросетью — на ваш выбор",
      ai: "За минуту она находит в решении ошибки и признаки списывания, а учителю помогает подобрать задачи и коротко описать, как идёт учёба. Для этого фото решений, снимки доски, отметки, ошибки, посещаемость и заметки учителей уходят через российский сервис ProxyAPI и серверы в Европе в США, компании OpenAI. Она обещает не обучать на них свои модели. Имя не передаём, но лист с решением уходит как есть: попросите ребёнка его не подписывать. Отметку по проверке нейросетью ставит платформа, учитель может её изменить. Проверка нейросетью — только с 14 лет: ребёнок может разрешить её и сам, а вы — выключить здесь же. Без неё решения проверит учитель.",
      // Родитель ещё не ответил, а ученик нейросеть уже разрешил. Род — по имени (guessNameGender), не угадали — мужской.
      allowedByStudentMale: "Сейчас она включена: ученик разрешил её сам. Если вы против, выберите ответ без нейросети — она сразу выключится.",
      allowedByStudentFemale:
        "Сейчас она включена: ученица разрешила её сама. Если вы против, выберите ответ без нейросети — она сразу выключится.",
      // {operator} — школа, с ИНН, если он вписан (operatorInPledge, lib/legal/operator.ts).
      pledge:
        "Я родитель или иной законный представитель ребёнка и разрешаю {operator} обрабатывать его данные, как описано выше и в {fullText}.",
      withAi: "Даю согласие, с нейросетью.",
      // Вторая строка на той же кнопке, тем же размером: нажал — подтвердил возраст.
      withAiAge: "Ребёнку есть 14 лет",
      withoutAi: "Даю согласие, без нейросети",
      term: "Согласие действует, пока ребёнок учится в школе. Изменить или отозвать его можно в любой день по этой же ссылке или через учителя. Если вы против того, чтобы школа хранила эти данные, напишите учителю."
    }
  },
  page: {
    // Имя ребёнка — с первой буквой фамилии: ссылка может уйти не туда.
    student: "Ученик: {name}",
    // Описание в карточке ссылки, которую рисует мессенджер: без имени ребёнка.
    preview: "Ответ занимает минуту, паспорт и регистрация не нужны.",
    signerName: "Ваши имя и фамилия",
    // Кто подготовил ссылку; рода не угадываем.
    sentBy: "Ссылка от учителя: {name}",
    staffView: "Вы вошли на сайт как учитель, поэтому это только просмотр. Ответить должен родитель со своего телефона."
  },
  done: {
    title: "Спасибо, согласие записано",
    // Нейросеть была разрешена, а теперь нет.
    sentBefore: "Решения, отправленные нейросети раньше, получатели удаляют сами, обычно за 30 дней.",
    signed: "{name} · {when}",
    aiYes: "Проверка нейросетью: можно",
    aiNo: "Проверка нейросетью: нельзя",
    // ИИ выключен в дев-панели для всех.
    paused: "Нейросеть пока выключена у всех, включим её позже.",
    // Родитель разрешил, а выключил её другой.
    offBySchool: "Сейчас она выключена школой. Спросите об этом учителя.",
    offByStudentMale: "Сейчас она выключена: так выбрал ученик.",
    offByStudentFemale: "Сейчас она выключена: так выбрала ученица.",
    parentNext: "Больше ничего делать не нужно. Передумаете — откройте эту же ссылку или напишите учителю.",
    // {date} — редакция текста; ссылка — на полный текст.
    parentVersion: "Вы согласились с текстом от {date}",
    change: "Изменить или отозвать"
  },
  withdraw: {
    keep: "Оставить как есть",
    // Третий выбор рядом с двумя кнопками ответа: note — вторая строка той же кнопки.
    button: "Отозвать согласие.",
    note: "Проверка нейросетью выключится, занятия продолжатся",
    title: "Отозвать согласие?",
    effect: "Проверка нейросетью выключится, занятия продолжатся.",
    effectOff: "Проверка нейросетью уже выключена, занятия продолжатся.",
    noteOff: "Занятия продолжатся",
    // Что стирает eraseAiTraces и что держится на договорённости об обучении (lib/legal/documents/privacy.ts, п. 7.2).
    erased: "Сотрём в течение недели: резюме и пояснения нейросети, её служебный разбор ошибок и пометки о списывании.",
    kept: "Останутся, пока есть учётная запись: отметки, комментарии к решениям, в том числе от нейросети, и заметки учителей. Фото решений — до срока из политики.",
    parentDelete: "Чтобы удалить и учётную запись ребёнка, напишите на {email}.",
    confirm: "Отозвать",
    cancel: "Оставить",
    pending: "Отзываем…",
    doneTitle: "Согласие отозвано",
    done: "{when}. Проверка нейросетью выключена, занятия продолжаются.",
    again: "Ответить снова"
  },
  unknown: {
    title: "Ссылка не открылась",
    text: "Возможно, она скопирована не целиком или уже не действует. Попросите у учителя новую."
  },
  // Без обращения: страницу может открыть и ученик.
  errors: {
    name: "Нужны имя и фамилия.",
    choice: "Нужно нажать одну из двух кнопок.",
    failed: "Ответ не записался. Можно попробовать ещё раз.",
    rateLimited: "Слишком много попыток. Повторить можно позже.",
    gone: "Ссылка больше не действует — новую пришлёт учитель.",
    // Отвечают в браузере, где входил ученик, а раньше с другого устройства выбрали «нельзя» (isParentYesBlocked).
    otherDevice: "Раньше с другого устройства ответили «без нейросети». Включить её можно с него же или через учителя.",
    // Ссылку открыли в браузере, где вошёл учитель или разработчик.
    staff: "Ответить должен родитель со своего телефона."
  },
  // Раздел «Документы» в настройках ученика: можно ли нейросеть и кто так решил.
  settings: {
    ask: "Проверка нейросетью: спросим разрешение, когда впервые отдашь ей решение.",
    ownYes: "Проверка нейросетью: можно, разрешение от {date}.",
    parentYes: "Проверка нейросетью: можно, родитель разрешил {date}.",
    ownNo: "Проверка нейросетью выключена {date}, решения проверяет учитель.",
    parentNo: "Проверка нейросетью выключена {date}: так решил родитель. Решения проверяет учитель.",
    underAge: "Проверка нейросетью — с 14 лет, пока решения проверяет учитель. Исполнится — скажи ему."
  },
  teacher: {
    title: "Согласия родителей",
    // Плашка в списках учеников и строка над списком согласий.
    counter: "Родители ответили: {n} из {total}",
    send: "Отправить ссылку",
    remind: "Напомнить",
    // На компьютере кнопка только копирует — так и называется.
    copyLink: "Скопировать сообщение",
    copyReminder: "Скопировать напоминание",
    // Счётчик считает список, который открыт: {all} — сколько учеников всего.
    counterScope: "Это избранные и ученики занятий на неделе, всего учеников {all}",
    chips: { ai: "с нейросетью", noAi: "без нейросети" },
    // На компьютере: на телефоне открывается «Поделиться», и подсказки не нужны.
    copied: "Сообщение скопировано — вставьте его в личный чат с родителем.",
    copyHint: "Кнопка копирует готовое сообщение со ссылкой — вставьте его в личный чат с родителем, без ученика.",
    markFailed: "Не удалось отметить, что ссылка отправлена.",
    // Строка состояния: сначала — кто решил про нейросеть, если не родитель, потом — ответил ли он. {who} — «Мария Смирнова,
    // 28 дек.», {when} — «28 дек.», обе с точкой; собирает consentStateText.
    states: {
      askMale: "Нейросеть ученик разрешит сам, когда впервые отдаст ей решение.",
      askFemale: "Нейросеть ученица разрешит сама, когда впервые отдаст ей решение.",
      ownYesMale: "Нейросеть: можно, ученик разрешил её сам, {when}",
      ownYesFemale: "Нейросеть: можно, ученица разрешила её сама, {when}",
      ownNoMale: "Нейросеть выключил сам ученик, {when}",
      ownNoFemale: "Нейросеть выключила сама ученица, {when}",
      schoolMale: "Нейросеть выключил {name}, {when} {why}",
      schoolFemale: "Нейросеть выключила {name}, {when} {why}",
      schoolUnknown: "Нейросеть выключена ({name}), {when} {why}",
      parentAsked: "Родитель против.",
      // Сразу после parentAsked: «ещё не ответил» следом за «против» спорило бы с ним.
      notSentByLink: "По ссылке он ещё не ответил",
      underAgeMale: "Ученику нет 14 лет.",
      underAgeFemale: "Ученице нет 14 лет.",
      notSent: "Родитель ещё не ответил",
      // Кто отправил — видно всем учителям; род — по имени (guessNameGender).
      // «Подготовила», а не «отправила»: сайт знает только, что сообщение скопировали или открыли «Поделиться».
      sentFemale: "Сообщение родителю подготовила {name} {date}, ответа нет",
      sentMale: "Сообщение родителю подготовил {name} {date}, ответа нет",
      sentUnknown: "Сообщение родителю подготовлено {date} ({name}), ответа нет",
      reminded: "Родителю напомнили {date}, ответа нет",
      parent: "Согласие: {who} {ai}",
      withdrawn: "Согласие отозвано {date}: нейросеть выключена, занятия продолжаются",
      aiYes: "Нейросеть: можно",
      aiNo: "Нейросеть: нельзя",
      viaDevice: "с устройства ученика"
    },
    // Сообщения родителю: {name} — имя ребёнка в именительном падеже, {link} — личная ссылка.
    message:
      "Здравствуйте! {name} занимается на учебной платформе нашей школы. Нужно ваше согласие на обработку данных ребёнка: это минута с телефона, паспорт и регистрация не нужны.\n{link}\nТам же можно разрешить или выключить проверку решений нейросетью: с 14 лет ребёнок может включить её и сам. На занятия ваш ответ не влияет.",
    reminder:
      "Здравствуйте! Напомню про ссылку: нужно ваше согласие на обработку данных ребёнка, это минута. {link}\nЕсли что-то смущает, спросите меня прямо здесь.",
    // Второе сообщение в окне с логином и паролем нового ученика.
    messageTitle: "Сообщение родителю",
    copyMessage: "Скопировать для родителя",
    // Страница ученика: выключить нейросеть одному ученику.
    turnOff: "Выключить нейросеть",
    turnOn: "Включить нейросеть",
    turnOffTitle: "Выключить нейросеть?",
    turnOnTitle: "Включить нейросеть?",
    // Ключи — почему её выключала школа.
    turnOnNotes: {
      "parent-asked": "Включайте, только если родитель теперь согласен. Кто и когда включил, останется в записи.",
      "under-age": "Включайте, если ученику уже есть 14 лет."
    },
    // Окно с логином нового ученика.
    underAgeNote: "Если ученику нет 14 лет, выключите ему нейросеть на его странице.",
    // Ключи — SchoolOffReason (lib/legal/consent.ts).
    offReasons: { "parent-asked": "Родитель против", "under-age": "Ещё нет 14 лет" },
    offNote: "Решения будете проверять вы.",
    // Необратимое — видно всегда: что стирает eraseAiTraces.
    eraseNote:
      "Резюме от ИИ, пояснения к наборам, пометки «похоже на списанное» и служебный разбор ошибок сотрутся сразу. Отметки и комментарии останутся.",
    cancel: "Отменить ответ родителя",
    cancelTitle: "Отменить ответ родителя?",
    cancelNote:
      "Нажимайте, если отвечал не родитель или ученику уже есть 18 и решает он сам. Ссылка, по которой ответили, больше не откроется.",
    cancelRestores: {
      allowed: "Снова будет действовать прежний ответ родителя: нейросеть можно.",
      refused: "Снова будет действовать прежний ответ родителя: нейросеть нельзя."
    },
    keep: "Оставить",
    saving: "Сохраняем…",
    // Ответ за это время закрыли или заменили.
    changedMeanwhile: "Ответ уже изменился — обновите страницу.",
    failed: "Не удалось сохранить. Попробуйте ещё раз.",
    empty: "Учеников пока нет.",
    // Короткая пометка в «Звонках родителям»: неразрывная, чтобы «нет» не уезжало на свою строку.
    callsNote: "согласия\u00a0ещё\u00a0нет"
  }
};

export const consentEn: typeof consentRu = {
  student: {
    title: "AI checking",
    what: "In a minute it finds mistakes and signs of copying in a solution, and it helps your teacher select problems for you and briefly describe how your studies are going. The platform sets the mark based on the check, and the teacher can change it.",
    data: "For this, photos of solutions, snapshots of the board, marks, mistakes, attendance and teachers' notes are sent through the ProxyAPI service and servers in Europe to OpenAI in the USA. It promises not to train its models on them. We don't pass on your name, but the sheet is sent as it is: do not sign it.",
    pledge:
      "I am 14 or older and I allow {operator} to process my data as described above and in the {fullText}. You can change your mind in the settings.",
    allow: "I allow it, I am 14 or older",
    decline: "Without AI, my teacher will check",
    failed: "The answer wasn't saved. Please try again.",
    close: "Close",
    turnOn: "Turn on AI checking",
    turnOff: "Turn off AI checking",
    turnOffTitle: "Turn off AI checking?",
    turnOffEffect: "Your teacher will check the solutions; nothing else changes. You can turn it back on any day.",
    turnOffErased:
      "If you don't turn it back on within a week, the AI summary and explanations, its internal error analysis and the notes about copying are erased. The marks and comments on solutions stay.",
    turnOffSent: "Solutions sent to AI earlier are deleted by the recipients themselves, usually within 30 days.",
    turnOffKeep: "Keep it on",
    turningOff: "Turning off…"
  },
  form: {
    title: "Consent to data processing",
    fullText: "full text of the consent (in Russian)",
    operatorWithInn: "{operator}, INN {inn},",
    now: "Now. {choice}",
    current: "current",
    answeredBy: "Answering: {name}",
    someoneElse: "Someone else is answering",
    terms: "Read the terms again",
    parent: {
      data: "For lessons on the learning platform, the school collects, stores and uses the child's name and login, assignments, photos of solutions, marks, timetable, attendance and teachers' notes about their studies. In video lessons the child is seen and heard by the teacher and other students; nothing is recorded. The data is kept in Russia, in the Yandex cloud.",
      aiTitle: "AI checking — your choice",
      ai: "In a minute it finds mistakes and signs of copying in a solution, and it helps the teacher select problems and briefly describe how the studies are going. For this, photos of solutions, snapshots of the board, marks, mistakes, attendance and teachers' notes are sent through the Russian service ProxyAPI and servers in Europe to OpenAI in the USA. It promises not to train its models on them. We don't pass on the name, but the sheet with the solution is sent as it is: please ask the child not to sign it. The platform sets the mark based on the AI check, and the teacher can change it. AI checking is only for students aged 14 and over: the child can allow it too, and you can turn it off right here. Without it, the teacher checks the solutions.",
      allowedByStudentMale:
        "It is on now: the student has allowed it. If you object, choose the answer without AI checking and it will be switched off at once.",
      allowedByStudentFemale:
        "It is on now: the student has allowed it. If you object, choose the answer without AI checking and it will be switched off at once.",
      pledge:
        "I am the child's parent or other legal representative and I allow {operator} to process the child's data as described above and in the {fullText}.",
      withAi: "I consent, with AI checking.",
      withAiAge: "The child is 14 or older",
      withoutAi: "I consent, without AI checking",
      term: "The consent is valid while the child studies at the school. You can change or withdraw it on any day using this same link or through the teacher. If you object to the school keeping this data, write to the teacher."
    }
  },
  page: {
    student: "Student: {name}",
    preview: "It takes a minute, no passport or registration needed.",
    signerName: "Your first name and surname",
    sentBy: "Link from the teacher: {name}",
    staffView: "You are signed in as a teacher, so this is a preview. The parent has to answer on their own phone."
  },
  done: {
    title: "Thank you, the consent is recorded",
    sentBefore: "Solutions sent to AI earlier are deleted by the recipients themselves, usually within 30 days.",
    signed: "{name} · {when}",
    aiYes: "AI checking: allowed",
    aiNo: "AI checking: not allowed",
    paused: "AI is switched off for everyone at the moment; we will turn it on later.",
    offBySchool: "It is currently switched off by the school. Please ask the teacher about it.",
    offByStudentMale: "It is currently off: this is what the student chose.",
    offByStudentFemale: "It is currently off: this is what the student chose.",
    parentNext: "There is nothing else to do. If you change your mind, open this same link or write to the teacher.",
    parentVersion: "You agreed to the text of {date}",
    change: "Change or withdraw"
  },
  withdraw: {
    keep: "Leave as it is",
    button: "Withdraw consent.",
    note: "AI checking will be switched off, lessons will go on",
    title: "Withdraw consent?",
    effect: "AI checking will be switched off, lessons will go on.",
    effectOff: "AI checking is already off, lessons will go on.",
    noteOff: "Lessons will go on",
    erased: "Erased within a week: the AI summary and explanations, its internal error analysis and the “copying suspected” notes.",
    kept: "Kept while the account exists: marks, comments on solutions, including those by AI, and teachers' notes. Photos of solutions are kept until the term stated in the policy.",
    parentDelete: "To delete the child's account as well, write to {email}.",
    confirm: "Withdraw",
    cancel: "Keep it",
    pending: "Withdrawing…",
    doneTitle: "Consent withdrawn",
    done: "{when}. AI checking is switched off, lessons go on.",
    again: "Answer again"
  },
  unknown: {
    title: "The link didn't open",
    text: "It may have been copied incompletely or is no longer valid. Ask the teacher for a new one."
  },
  errors: {
    name: "Enter a first name and surname.",
    choice: "One of the two buttons has to be pressed.",
    failed: "The answer wasn't saved. Please try again.",
    rateLimited: "Too many attempts. Try again later.",
    gone: "The link is no longer valid — the teacher will send a new one.",
    otherDevice: "An earlier answer from another device was “without AI”. It can be turned on from that device or through the teacher.",
    staff: "The parent has to answer on their own phone."
  },
  settings: {
    ask: "AI checking: we will ask for permission the first time you hand in a solution to it.",
    ownYes: "AI checking: allowed by you on {date}.",
    parentYes: "AI checking: allowed by your parent on {date}.",
    ownNo: "AI checking was turned off on {date}; your teacher checks the solutions.",
    parentNo: "AI checking was turned off on {date}: this is your parent's decision. Your teacher checks the solutions.",
    underAge: "AI checking is for students aged 14 and over; for now your teacher checks the solutions. Tell them when you turn 14."
  },
  teacher: {
    title: "Parental consents",
    counter: "Parents who answered: {n} of {total}",
    send: "Send the link",
    remind: "Remind",
    copyLink: "Copy the message",
    copyReminder: "Copy the reminder",
    counterScope: "These are your favourites and students with lessons this week; {all} students in total",
    chips: { ai: "with AI", noAi: "without AI" },
    copied: "The message is copied — paste it into your private chat with the parent.",
    copyHint: "The button copies a ready message with the link — paste it into your private chat with the parent, without the student.",
    markFailed: "Could not mark the link as sent.",
    states: {
      askMale: "The student will allow AI themselves the first time they hand in a solution to it.",
      askFemale: "The student will allow AI themselves the first time they hand in a solution to it.",
      ownYesMale: "AI: allowed by the student, {when}",
      ownYesFemale: "AI: allowed by the student, {when}",
      ownNoMale: "The student turned AI off, {when}",
      ownNoFemale: "The student turned AI off, {when}",
      schoolMale: "{name} turned AI off, {when} {why}",
      schoolFemale: "{name} turned AI off, {when} {why}",
      schoolUnknown: "{name} turned AI off, {when} {why}",
      parentAsked: "The parent objects.",
      notSentByLink: "They haven't answered the link yet",
      underAgeMale: "The student is under 14.",
      underAgeFemale: "The student is under 14.",
      notSent: "The parent hasn't answered yet",
      sentFemale: "{name} prepared the message for the parent on {date}, no answer",
      sentMale: "{name} prepared the message for the parent on {date}, no answer",
      sentUnknown: "The message for the parent was prepared on {date} ({name}), no answer",
      reminded: "The parent was reminded on {date}, no answer",
      parent: "Consent: {who} {ai}",
      withdrawn: "Consent withdrawn on {date}: AI is off, lessons go on",
      aiYes: "AI: allowed",
      aiNo: "AI: not allowed",
      viaDevice: "on the student's device"
    },
    message:
      "Hello! {name} studies on our school's learning platform. We need your consent to process the child's data: it takes a minute on your phone, no passport or registration needed.\n{link}\nThere you can also allow or turn off AI checking of solutions: from the age of 14 the child can turn it on too. Your answer does not affect the lessons.",
    reminder:
      "Hello! A reminder about the link: we need your consent to process the child's data, it takes a minute. {link}\nIf anything worries you, just ask me here.",
    messageTitle: "Message for the parent",
    copyMessage: "Copy for the parent",
    turnOff: "Turn AI off",
    turnOn: "Turn AI on",
    turnOffTitle: "Turn AI off?",
    turnOnTitle: "Turn AI on?",
    turnOnNotes: {
      "parent-asked": "Do this only if the parent now agrees. Who turned it on and when stays on record.",
      "under-age": "Do this if the student is already 14."
    },
    underAgeNote: "If the student is under 14, turn AI off on their page.",
    offReasons: { "parent-asked": "The parent objects", "under-age": "Under 14" },
    offNote: "You will check the solutions.",
    eraseNote:
      "The AI summary, explanations of the sets, the “copying suspected” notes and the internal error analysis are erased at once. The marks and comments stay.",
    cancel: "Cancel the parent's answer",
    cancelTitle: "Cancel the parent's answer?",
    cancelNote:
      "Do this if it wasn't the parent who answered, or if the student is already 18 and decides for themselves. The link used to answer will stop opening.",
    cancelRestores: {
      allowed: "The parent's earlier answer will apply again: AI allowed.",
      refused: "The parent's earlier answer will apply again: AI not allowed."
    },
    keep: "Keep it",
    saving: "Saving…",
    changedMeanwhile: "The answer has already changed — reload the page.",
    failed: "Could not save. Please try again.",
    empty: "No students yet.",
    callsNote: "no\u00a0consent\u00a0yet"
  }
};
