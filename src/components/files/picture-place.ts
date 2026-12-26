// Which part of a tall picture is before the eyes, whatever the width it is drawn at (pure — tests/picture-place.test.ts).

/** `middle` — the share of the picture's height that stands in the middle of the pane; 0 — the picture stands at its beginning. */
export type PicturePlace = { fileId: string; middle: number };
export type PictureSize = { pane: number; content: number };

export function placeAt(fileId: string, offset: number, { pane, content }: PictureSize): PicturePlace {
  return { fileId, middle: offset <= 0 || content <= 0 ? 0 : (offset + pane / 2) / content };
}

export function placeOffset({ middle }: PicturePlace, { pane, content }: PictureSize): number {
  return middle === 0 ? 0 : Math.max(0, Math.min(content - pane, middle * content - pane / 2));
}

/** Kept by the page: it outlives the pane, which a tablet split in two draws anew. */
export type PicturePlaceStore = { read: () => PicturePlace | null; write: (place: PicturePlace) => void };

export function createPicturePlace(): PicturePlaceStore {
  let place: PicturePlace | null = null;
  return {
    read: () => place,
    write: (next) => {
      place = next;
    },
  };
}
