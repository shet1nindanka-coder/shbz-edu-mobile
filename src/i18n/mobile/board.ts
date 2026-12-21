// Mobile-only strings of the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.5). The site texts of the
// board stay in `dict.whiteboard` and `dict.apiCommon.whiteboard`; this file holds only what exists in the app:
// accessibility names of the canvas, the photo source sheet, the condition actions that replace the site's
// «Страница из PDF» (94 R29) and the Demo data switch. The board area owns this file and adds its keys here.
const ru = {
  a11y: {
    canvas: "Лист доски",
    page: "Страница {n} из {total}",
    member: "{name} на доске",
    // A size button of the text sheet shows only «A» in that size.
    textSize: "Размер {n}",
    // The «+N» circle after the avatars.
    morePeople: "Ещё {n} на доске"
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
    textSize: "Size {n}",
    morePeople: "{n} more on the board"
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
