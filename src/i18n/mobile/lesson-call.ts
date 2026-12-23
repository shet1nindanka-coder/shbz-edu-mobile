// Mobile-only strings of the lesson video call (docs/spec/95-sync-lesson-call.md §3.6). The site texts stay in
// `dict.call` and `dict.apiCommon.lessonCall`; this file holds only what exists in the app: the demo participants,
// where a phone allows the camera, the sheet actions. As on the site, no sentence of the call says «ты» or «вы»: the
// same screen is a student's and a teacher's. The lesson-call area owns this file and adds its keys here.
const ru = {
  // Under the check before the call while the other participants are simulated; a real connection has no such line.
  demoNote: "Демо: участники показаны, звука нет",
  // Under «Звонок ещё не открыт»; the site's «Страница обновится сама.» after it is a hint.
  opens: "Откроется {time}",
  // Instead of `dict.call.help.denied_*`, which explain Safari and Chrome.
  help: {
    deniedCamera: "Разрешить камеру — в настройках телефона.",
    deniedMic: "Разрешить микрофон — в настройках телефона.",
    deniedBoth: "Разрешить камеру и микрофон — в настройках телефона."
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
  opens: "Opens on {time}",
  help: {
    deniedCamera: "Allow the camera in the phone's settings.",
    deniedMic: "Allow the microphone in the phone's settings.",
    deniedBoth: "Allow the camera and the microphone in the phone's settings."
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
