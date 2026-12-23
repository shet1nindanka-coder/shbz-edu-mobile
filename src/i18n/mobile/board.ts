// Mobile-only strings of the lesson whiteboard (docs/spec/95-sync-whiteboard.md §3.9). The site texts of the
// board stay in `dict.whiteboard` and `dict.apiCommon.whiteboard`; this file holds only what exists in the app:
// accessibility names of the canvas, the photo source sheet, the condition actions the app keeps (96 R29) and the
// Demo data switch. The board area owns this file and adds its keys here.
const ru = {
  a11y: {
    canvas: "Лист доски",
    page: "Страница {n} из {total}",
    member: "{name} на доске",
    // The «+N» circle after the avatars.
    morePeople: "Ещё {n} на доске"
  },
  // Under «Доска ещё не открыта». The site's line names a time without its day and says twice as much; it is a hint.
  opens: {
    today: "Откроется в {time}",
    later: "Откроется {time}"
  },
  photo: {
    camera: "Снять",
    library: "Из галереи"
  },
  conditions: {
    openPdf: "Открыть PDF",
    putImage: "Картинку на доску"
  },
  demo: {
    script: "Участник на доске"
  }
};

const en: typeof ru = {
  a11y: {
    canvas: "Board sheet",
    page: "Page {n} of {total}",
    member: "{name} is on the board",
    morePeople: "{n} more on the board"
  },
  opens: {
    today: "Opens at {time}",
    later: "Opens on {time}"
  },
  photo: {
    camera: "Take photo",
    library: "From gallery"
  },
  conditions: {
    openPdf: "Open PDF",
    putImage: "Image to the board"
  },
  demo: {
    script: "Participant on the board"
  }
};

export const board = { ru, en };
