// Ported 1:1 from the site (lib/solution-photo-format.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/**
 * Форматы файлов, которыми ученик сдаёт решение — на уроке и в ДЗ. Чистые функции без браузерных и
 * серверных API — общие для кабинета (lib/solution-photo-prepare.ts) и сервера
 * (lib/solution-photo-convert.ts).
 *
 * В хранилище и на ИИ-проверку уходят только PNG и JPEG: всё остальное превращается в JPEG —
 * в браузере, если он умеет читать формат (PDF, WEBP, GIF…), иначе на сервере (HEIC в Chrome).
 */
import { format, plural, type Locale } from "@/lib/i18n";

/** Что предлагать в диалоге выбора файла: любые картинки, HEIC с iPhone и PDF-сканы. */
export const SOLUTION_FILE_ACCEPT = "image/*,.heic,.heif,application/pdf,.pdf";

/**
 * PNG/JPEG меньше этого размера уходят как есть; крупнее — пережимаются в JPEG 2560 px
 * (фото и сканы с ноутбука бывают по 10–20 МБ, а на одну загрузку всего 15 МБ).
 */
export const SOLUTION_PASS_THROUGH_MAX_BYTES = 3 * 1024 * 1024;

/**
 * Предел картинки по пикселям: 48-мегапиксельный HEIC с iPhone распаковывается в ~190 МБ RGBA.
 * Больше — уже не фото решения, а риск уронить процесс по памяти. Один потолок на приём,
 * миниатюры и сжатие перед ИИ-проверкой: маленький по весу файл может заявлять огромный кадр.
 */
export const MAX_DECODED_PIXELS = 60_000_000;

/**
 * Размер кадра PNG или JPEG по заголовку, без распаковки пикселей: маленький по весу файл
 * (скан PNG на 140 Мп весит меньше 3 МБ) может заявлять кадр больше MAX_DECODED_PIXELS.
 * Достаточно первых 64 КБ файла. Заголовок не разобран — null.
 */
export function readImageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // PNG: сигнатура 8 байт, затем чанк IHDR — ширина и высота по 4 байта.
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }

  // JPEG: маркеры подряд до SOFn (0xC0–0xCF, кроме DHT 0xC4, JPG 0xC8 и DAC 0xCC).
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;

    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        return null;
      }

      const marker = bytes[offset + 1];

      if (marker === 0xff) {
        offset += 1;
        continue;
      }

      const length = view.getUint16(offset + 2);

      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: view.getUint16(offset + 7), height: view.getUint16(offset + 5) };
      }

      if (length < 2) {
        return null;
      }

      offset += 2 + length;
    }
  }

  return null;
}

/** Форматы, которые сервер сам переводит в JPEG, если браузер не справился. */
export const SERVER_CONVERTIBLE_EXTENSIONS = [".heic", ".heif", ".webp", ".gif", ".avif", ".tif", ".tiff"] as const;

export type SolutionFileKind = "jpeg" | "png" | "pdf" | "heif" | "image" | "unsupported";

const KIND_BY_EXTENSION: Record<string, SolutionFileKind> = {
  ".jpg": "jpeg",
  ".jpeg": "jpeg",
  ".jfif": "jpeg",
  ".png": "png",
  ".pdf": "pdf",
  ".heic": "heif",
  ".heif": "heif",
  ".webp": "image",
  ".gif": "image",
  ".avif": "image",
  ".bmp": "image",
  ".tif": "image",
  ".tiff": "image"
};

const KIND_BY_MIME: Record<string, SolutionFileKind> = {
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/pjpeg": "jpeg",
  "image/png": "png",
  "application/pdf": "pdf",
  "image/heic": "heif",
  "image/heif": "heif",
  "image/heic-sequence": "heif",
  "image/heif-sequence": "heif"
};

export function solutionFileExtension(fileName: string) {
  const index = fileName.lastIndexOf(".");

  return index > 0 ? fileName.slice(index).toLowerCase() : "";
}

/**
 * Как обработать файл: по расширению, а без него — по MIME. Расширение главнее: браузеры
 * на Windows и Linux часто не знают MIME для HEIC и присылают пустой тип.
 */
export function classifySolutionFile(fileName: string, mimeType: string): SolutionFileKind {
  const byExtension = KIND_BY_EXTENSION[solutionFileExtension(fileName)];

  if (byExtension) {
    return byExtension;
  }

  const mime = mimeType.trim().toLowerCase();
  const byMime = KIND_BY_MIME[mime];

  if (byMime) {
    return byMime;
  }

  // Картинка неизвестного нам формата: браузер, возможно, её прочитает.
  return mime.startsWith("image/") && mime !== "image/svg+xml" ? "image" : "unsupported";
}

/** Можно ли отдать файл серверу как есть, если браузер не смог перевести его в JPEG. */
export function isServerConvertible(fileName: string) {
  return (SERVER_CONVERTIBLE_EXTENSIONS as readonly string[]).includes(solutionFileExtension(fileName));
}

/**
 * Имя без «#» и «?»: общая проверка загрузок (getFileExtension) обрезает имя на этих знаках,
 * как адрес, и «ДЗ #5.jpg» оставался без расширения — сервер отклонял всю пачку фото.
 */
export function safeSolutionFileName(fileName: string) {
  return fileName.replace(/[#?]/g, "_");
}

/** Имя JPEG-копии: «IMG_0042.HEIC» → «IMG_0042.jpg», страница PDF → «scan-p2.jpg». */
export function toJpegFileName(fileName: string, page?: number) {
  const trimmed = safeSolutionFileName(fileName).trim();
  const index = trimmed.lastIndexOf(".");
  const base = (index > 0 ? trimmed.slice(0, index) : trimmed) || "photo";

  return page === undefined ? `${base}.jpg` : `${base}-p${page}.jpg`;
}

export type SolutionFileProblemTexts = {
  fileRejected: string;
  fileUnreadable: string;
  pdfPagesSkipped: string;
  pageForms: readonly string[];
};

/**
 * Что из выбранного не вошло — по фразе на причину. Тексты передаются разделом словаря
 * (dict.student.solutionFiles), чтобы lib не тянул словари в клиентский бандл.
 */
export function solutionFileProblems(
  prepared: { rejected: string[]; unreadable: string[]; pdfPagesSkipped: number },
  texts: SolutionFileProblemTexts,
  locale: Locale
): string[] {
  const messages: string[] = [];

  if (prepared.rejected.length > 0) {
    messages.push(format(texts.fileRejected, { names: prepared.rejected.join(", ") }));
  }

  if (prepared.unreadable.length > 0) {
    messages.push(format(texts.fileUnreadable, { names: prepared.unreadable.join(", ") }));
  }

  if (prepared.pdfPagesSkipped > 0) {
    messages.push(
      format(texts.pdfPagesSkipped, { count: plural(locale, prepared.pdfPagesSkipped, texts.pageForms) })
    );
  }

  return messages;
}

/** Есть ли у файла превью в браузере: PNG/JPEG — да; всё прочее браузер уже не смог прочитать. */
export function isPreviewableSolutionPhoto(fileName: string, mimeType: string) {
  const kind = classifySolutionFile(fileName, mimeType);
  return kind === "jpeg" || kind === "png";
}
