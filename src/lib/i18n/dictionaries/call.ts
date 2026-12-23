// Видеозвонок занятия (components/lesson-call/**, /call/[lessonId]). Строки видят и учитель, и
// ученик — без обращения на «ты»/«вы»; подсказки при сбое — инструкциями: что открыть и нажать.
export const callRu = {
  title: "Видеозвонок",
  region: "Видеозвонок занятия",
  // {time} — когда откроется.
  upcomingToday: "Откроется в {time}. Ученики смогут войти за 5 минут до начала.",
  upcoming: "Откроется {time}. Ученики смогут войти за 5 минут до начала.",
  unscheduled: "Звонок появится, когда занятию назначат время.",
  empty: "В звонке пока никого.",
  // {names} — кто уже в звонке.
  inside: "В звонке: {names}",
  // Кнопка звонка в ряду действий занятия: {time} — когда откроется сегодня.
  opensAt: "Видеозвонок с {time}",
  inCall: "В звонке",
  toCall: "Показать звонок",
  expandCall: "Развернуть звонок",
  rejoin: "Вернуться в звонок",
  dismissRejoin: "Не возвращаться",
  opening: "Открываем…",
  copyLink: "Скопировать ссылку",
  linkCopied: "Ссылка скопирована",
  linkHint: "По ссылке войдут только участники этого занятия.",
  cancel: "Отмена",
  hide: "Скрыть",
  you: "Вы",
  leader: "Ведущий",
  setup: {
    title: "Проверка перед звонком",
    cameraOff: "Камера выключена",
    cameraStarting: "Включаем камеру…",
    join: "Войти в звонок",
    joinWithout: "Войти без камеры",
    joining: "Подключаем…",
    level: "Громкость микрофона",
    levelHint: "Полоска двигается от голоса — микрофон работает."
  },
  controls: {
    region: "Управление звонком",
    micOn: "Включить микрофон",
    micOff: "Выключить микрофон",
    cameraOn: "Включить камеру",
    cameraOff: "Выключить камеру",
    flip: "Перевернуть камеру",
    flipShort: "Перевернуть",
    screenOn: "Показать экран",
    screenOff: "Остановить показ экрана",
    devices: "Камера и микрофон",
    fullscreen: "На весь экран",
    exitFullscreen: "Выйти из полного экрана",
    minimize: "Свернуть в маленькое окно",
    grid: "Показать всех сеткой",
    speaker: "Показать одного крупно",
    more: "Ещё",
    leave: "Выйти",
    leaveAria: "Выйти из звонка"
  },
  devices: {
    camera: "Камера",
    mic: "Микрофон",
    speaker: "Динамик",
    default: "По умолчанию",
    // {n} — порядковый номер устройства без имени.
    unnamed: "Устройство {n}",
    none: "Список появится, когда браузер разрешит камеру или микрофон.",
    done: "Готово"
  },
  tile: {
    // {name} — участник.
    pin: "Закрепить крупно: {name}",
    unpin: "Открепить",
    pinned: "Закреплено",
    screenOf: "Экран: {name}",
    micOff: "Микрофон выключен",
    cameraOff: "Камера выключена",
    menu: "Действия: {name}",
    zoomIn: "Приблизить",
    zoomOut: "Отдалить",
    rotate: "Повернуть",
    reset: "Показать целиком",
    frozen: "Видео остановилось — ждём связь",
    weakRemote: "Слабая связь у участника",
    weakOwn: "Слабая связь на этом устройстве"
  },
  moderate: {
    mute: "Выключить микрофон",
    stopScreen: "Остановить показ экрана",
    remove: "Удалить из звонка",
    // {name} — ученик.
    removeTitle: "Удалить из звонка: {name}?",
    removeText: "Вернуться без разрешения ведущего не получится. На само занятие это не влияет.",
    removing: "Удаляем…",
    failed: "Не получилось. Можно повторить.",
    removedList: "Удалены из звонка:",
    allow: "Пустить обратно"
  },
  floating: {
    region: "Окно звонка",
    toLesson: "К занятию",
    collapse: "Свернуть окно",
    expand: "Развернуть окно",
    resize: "Изменить размер окна",
    move: "Переместить окно"
  },
  status: {
    connecting: "Подключаем…",
    reconnecting: "Связь прервалась — подключаемся снова…",
    alone: "В звонке больше никого.",
    soundBlocked: "Браузер не включил звук.",
    enableSound: "Включить звук"
  },
  notices: {
    mutedByLeader: "Ведущий выключил микрофон. Включить его можно в любой момент.",
    screenStopped: "Ведущий остановил показ экрана.",
    screenLost: "Связь прерывалась, показ экрана остановился. Его можно включить снова.",
    flipFailed: "Не получилось переключить камеру — работает прежняя.",
    screenFailed: "Не получилось показать экран."
  },
  ended: {
    moved: "Звонок открыт на другом устройстве.",
    moveHere: "Перенести звонок сюда",
    removed: "Ведущий удалил этот аккаунт из звонка.",
    finished: "Звонок завершён.",
    lost: "Связь пропала, и подключиться снова не получилось."
  },
  problems: {
    camera_denied: "Нет разрешения на камеру",
    mic_denied: "Нет разрешения на микрофон",
    both_denied: "Нет разрешения на камеру и микрофон",
    camera_busy: "Камеру занимает другая программа",
    mic_busy: "Микрофон занимает другая программа",
    camera_missing: "Камера не найдена",
    mic_missing: "Микрофон не найден",
    unsupported: "Этот браузер не умеет видеозвонки",
    network: "Сеть не пускает в звонок",
    server: "Видеосервер не отвечает",
    elsewhere: "Этот аккаунт уже в звонке на другом устройстве"
  },
  help: {
    denied_ios: "Настройки iPhone → Приложения → Safari → «Камера» и «Микрофон» → «Разрешить». Потом обновить страницу.",
    denied_android: "Значок слева от адреса сайта → «Разрешения» → включить камеру и микрофон. Потом обновить страницу.",
    denied_desktop: "Значок слева от адреса сайта → разрешить камеру и микрофон. Потом обновить страницу.",
    busy: "Закрыть другие звонки и программы с камерой (Zoom, Telegram, FaceTime) и нажать «Повторить».",
    missing: "Проверить, что устройство подключено, и нажать «Повторить». Войти в звонок можно и без него.",
    unsupported: "Открыть сайт в Safari на iPhone или в Chrome на Android и компьютере, а не внутри другого приложения.",
    network: "Выключить VPN. Если не помогло — сменить Wi-Fi на мобильный интернет или наоборот и нажать «Повторить».",
    server: "Подождать минуту и нажать «Повторить». Доска и номера занятия работают и без звонка.",
    lost: "Проверить интернет. Если связь слабая, решение можно сдать фотографией на вкладке «Занятие»."
  },
  retry: "Повторить",
  // Слабая связь у себя: что сделать прямо сейчас.
  weakOwnHint: "Слабая связь. Поможет выключить камеру, а решение сдать фотографией на вкладке «Занятие».",
  finishWarning: "Видеозвонок завершится у всех участников.",
  page: {
    title: "Звонок занятия",
    deniedTitle: "Звонок недоступен",
    denied: "Ссылка неверная, занятие удалено или этот аккаунт в нём не участвует.",
    disabled: "Для этого занятия видеозвонки не включены.",
    upcomingTitle: "Звонок ещё не открыт",
    // {time} — когда откроется.
    upcoming: "Откроется {time}. Страница обновится сама.",
    closedTitle: "Звонок завершён",
    closed: "Занятие закончилось, и звонок закрыт.",
    unscheduled: "У занятия нет времени — звонок появится, когда его назначат.",
    home: "На главную"
  }
};

export const callEn: typeof callRu = {
  title: "Video call",
  region: "Lesson video call",
  upcomingToday: "Opens at {time}. Students can join 5 minutes before the start.",
  upcoming: "Opens on {time}. Students can join 5 minutes before the start.",
  unscheduled: "The call appears once the lesson has a time.",
  empty: "Nobody is in the call yet.",
  inside: "In the call: {names}",
  opensAt: "Video call from {time}",
  inCall: "In the call",
  toCall: "Show the call",
  expandCall: "Expand the call",
  rejoin: "Return to the call",
  dismissRejoin: "Don't return",
  opening: "Opening…",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  linkHint: "Only participants of this lesson can use the link.",
  cancel: "Cancel",
  hide: "Hide",
  you: "You",
  leader: "Teacher",
  setup: {
    title: "Check before the call",
    cameraOff: "Camera is off",
    cameraStarting: "Turning the camera on…",
    join: "Enter the call",
    joinWithout: "Enter without a camera",
    joining: "Connecting…",
    level: "Microphone level",
    levelHint: "If the bar moves when you speak, the microphone works."
  },
  controls: {
    region: "Call controls",
    micOn: "Turn the microphone on",
    micOff: "Turn the microphone off",
    cameraOn: "Turn the camera on",
    cameraOff: "Turn the camera off",
    flip: "Flip the camera",
    flipShort: "Flip",
    screenOn: "Share the screen",
    screenOff: "Stop sharing the screen",
    devices: "Camera and microphone",
    fullscreen: "Full screen",
    exitFullscreen: "Exit full screen",
    minimize: "Minimise to a small window",
    grid: "Show everyone in a grid",
    speaker: "Show one person large",
    more: "More",
    leave: "Leave",
    leaveAria: "Leave the call"
  },
  devices: {
    camera: "Camera",
    mic: "Microphone",
    speaker: "Speaker",
    default: "Default",
    unnamed: "Device {n}",
    none: "The list appears once the browser allows the camera or microphone.",
    done: "Done"
  },
  tile: {
    pin: "Pin large: {name}",
    unpin: "Unpin",
    pinned: "Pinned",
    screenOf: "Screen: {name}",
    micOff: "Microphone is off",
    cameraOff: "Camera is off",
    menu: "Actions: {name}",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    rotate: "Rotate",
    reset: "Fit to view",
    frozen: "The video has stopped — waiting for the connection",
    weakRemote: "The participant has a weak connection",
    weakOwn: "Weak connection on this device"
  },
  moderate: {
    mute: "Turn the microphone off",
    stopScreen: "Stop screen sharing",
    remove: "Remove from the call",
    removeTitle: "Remove from the call: {name}?",
    removeText: "They won't be able to return without the teacher's permission. The lesson itself isn't affected.",
    removing: "Removing…",
    failed: "That didn't work. Please try again.",
    removedList: "Removed from the call:",
    allow: "Let back in"
  },
  floating: {
    region: "Call window",
    toLesson: "To the lesson",
    collapse: "Collapse the window",
    expand: "Expand the window",
    resize: "Resize the window",
    move: "Move the window"
  },
  status: {
    connecting: "Connecting…",
    reconnecting: "Connection lost — reconnecting…",
    alone: "Nobody else is in the call.",
    soundBlocked: "The browser hasn't turned the sound on.",
    enableSound: "Turn the sound on"
  },
  notices: {
    mutedByLeader: "The teacher turned the microphone off. It can be turned back on at any time.",
    screenStopped: "The teacher stopped the screen sharing.",
    screenLost: "The connection dropped and screen sharing stopped. It can be started again.",
    flipFailed: "Couldn't switch the camera — the previous one is still on.",
    screenFailed: "Couldn't share the screen."
  },
  ended: {
    moved: "The call is open on another device.",
    moveHere: "Move the call here",
    removed: "The teacher removed this account from the call.",
    finished: "The call has ended.",
    lost: "The connection was lost and couldn't be restored."
  },
  problems: {
    camera_denied: "No permission to use the camera",
    mic_denied: "No permission to use the microphone",
    both_denied: "No permission for the camera and microphone",
    camera_busy: "Another app is using the camera",
    mic_busy: "Another app is using the microphone",
    camera_missing: "No camera found",
    mic_missing: "No microphone found",
    unsupported: "This browser doesn't support video calls",
    network: "The network is blocking the call",
    server: "The video server isn't responding",
    elsewhere: "This account is already in the call on another device"
  },
  help: {
    denied_ios: "iPhone Settings → Apps → Safari → Camera and Microphone → Allow. Then reload the page.",
    denied_android: "The icon to the left of the site address → Permissions → turn on the camera and microphone. Then reload the page.",
    denied_desktop: "The icon to the left of the site address → allow the camera and microphone. Then reload the page.",
    busy: "Close other calls and apps that use the camera (Zoom, Telegram, FaceTime) and press Try again.",
    missing: "Check that the device is plugged in and press Try again. It's possible to join without it.",
    unsupported: "Open the site in Safari on iPhone, or in Chrome on Android and computers, not inside another app.",
    network: "Turn the VPN off. If that doesn't help, switch from Wi-Fi to mobile data or back and press Try again.",
    server: "Wait a minute and press Try again. The whiteboard and problems work without the call.",
    lost: "Check the internet connection. If it's weak, a solution can be submitted as a photo on the Lesson tab."
  },
  retry: "Try again",
  weakOwnHint: "Weak connection. Turning the camera off helps; a solution can be submitted as a photo on the Lesson tab.",
  finishWarning: "The video call will end for everyone.",
  page: {
    title: "Lesson call",
    deniedTitle: "The call isn't available",
    denied: "The link is wrong, the lesson was deleted, or this account isn't part of it.",
    disabled: "Video calls aren't turned on for this lesson.",
    upcomingTitle: "The call isn't open yet",
    upcoming: "Opens {time}. The page will refresh by itself.",
    closedTitle: "The call has ended",
    closed: "The lesson is over and the call is closed.",
    unscheduled: "The lesson has no time yet — the call appears once it's scheduled.",
    home: "Home"
  }
};
