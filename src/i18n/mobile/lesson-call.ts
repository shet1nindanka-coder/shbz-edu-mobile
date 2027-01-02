// Mobile-only strings of the lesson video call (docs/spec/95-sync-lesson-call.md §3.6). The site texts stay in
// `dict.call` and `dict.apiCommon.lessonCall`; this file holds only what exists in the app: the demo participants,
// where a phone allows the camera, the sheet actions. As on the site, no sentence of the call says «ты» or «вы»: the
// same screen is a student's and a teacher's. The exceptions have two forms by the role: the label of one's own
// picture (`you`; the site's «Вы» stays for the staff), the line over the check before the call (`setup.unseen…`), the one right after
// joining without the devices (`said.unseen…`), the one after the red handset (`left…`) and the one only a student reads (`unheard`).
// The lesson-call area owns this file and adds its keys here.
const ru = {
  // On the check before the call while the other participants are simulated; a real connection has no such line.
  demoNote: "Демо: участники показаны, звука нет",
  // The label of a student's own picture.
  you: "Ты",
  setup: {
    // Over the own picture until «Войти» is pressed.
    unseenStudent: "Тебя пока не видно и не слышно",
    unseen: "Вас пока не видно и не слышно",
    // Two lines under each round button.
    mic: { name: "микрофон", on: "включён", off: "выключен" },
    camera: { name: "камера", on: "включена", off: "выключена" },
    // Next to the site's «Войти в звонок» and «Войти без камеры».
    withoutMic: "Войти без микрофона",
    withoutBoth: "Войти без камеры и микрофона"
  },
  // Over the picture for a moment: what is on right after joining, and what a press has done. The marks of the buttons alone left people
  // guessing, and of the last two they thought that everybody sees them so.
  said: {
    unseenStudent: "Тебя не видно и не слышно",
    unseen: "Вас не видно и не слышно",
    micOn: "Микрофон включён",
    micOff: "Микрофон выключен",
    cameraOn: "Камера включена",
    cameraOff: "Камера выключена",
    rotated: "Повёрнуто только на этом экране",
    enlarged: "Крупно только на этом экране"
  },
  // A leader shares his screen while another picture is pinned over it; the link takes the pin off.
  sharing: { text: "{name} показывает экран", open: "Открыть" },
  // To a pupil alone with the teacher until his microphone has been on once: he comes in silent (102 · 3.8). Only he reads it, so «тебя».
  // Spoken with the site's `controls.micOn` after it.
  unheard: { text: "Тебя не слышно", turnOn: "Включить" },
  // Over «Вернуться в звонок», for a few seconds after the red handset.
  leftStudent: "Тебя больше не видно и не слышно",
  left: "Вас больше не видно и не слышно",
  // Under «Звонок ещё не открыт»; the site's «Страница обновится сама.» after it is a hint.
  opens: "Откроется {time}",
  // Instead of `dict.call.help.denied_*`, which explain Safari and Chrome.
  help: {
    deniedCamera: "Разрешить камеру — в настройках телефона.",
    deniedMic: "Разрешить микрофон — в настройках телефона.",
    deniedBoth: "Разрешить камеру и микрофон — в настройках телефона.",
    // Under «Нет интернета» (`common.offline.banner`): the card goes by itself, entering is a press.
    offline: "Войти можно, когда он появится"
  },
  actions: {
    pin: "Закрепить крупно",
    // The button of the question «Удалить из звонка: Артём Кузнецов?»: the whole phrase does not fit into half a sheet.
    remove: "Удалить"
  },
  // The heading over the removed students in the leader's «⋯».
  removedTitle: "Удалены из звонка",
  a11y: {
    // Added to a tile's name while its person speaks (the ring around it).
    speaking: "говорит"
  }
};

const en: typeof ru = {
  demoNote: "Demo: participants are simulated, no sound",
  you: "You",
  setup: {
    unseenStudent: "Nobody sees or hears you yet",
    unseen: "Nobody sees or hears you yet",
    mic: { name: "mic", on: "on", off: "off" },
    camera: { name: "camera", on: "on", off: "off" },
    withoutMic: "Join without a microphone",
    withoutBoth: "Join without camera or microphone"
  },
  said: {
    unseenStudent: "Nobody sees or hears you",
    unseen: "Nobody sees or hears you",
    micOn: "Microphone is on",
    micOff: "Microphone is off",
    cameraOn: "Camera is on",
    cameraOff: "Camera is off",
    rotated: "Rotated on this screen only",
    enlarged: "Enlarged on this screen only"
  },
  sharing: { text: "{name} is sharing the screen", open: "Open" },
  unheard: { text: "Nobody hears you", turnOn: "Turn on" },
  leftStudent: "Nobody sees or hears you now",
  left: "Nobody sees or hears you now",
  opens: "Opens on {time}",
  help: {
    deniedCamera: "Allow the camera in the phone's settings.",
    deniedMic: "Allow the microphone in the phone's settings.",
    deniedBoth: "Allow the camera and the microphone in the phone's settings.",
    offline: "You can enter once it is back"
  },
  actions: {
    pin: "Pin large",
    remove: "Remove"
  },
  removedTitle: "Removed from the call",
  a11y: {
    speaking: "speaking"
  }
};

export const lessonCall = { ru, en };
