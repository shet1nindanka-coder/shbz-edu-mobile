// Ported 1:1 from the site (lib/solution-photo-format.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE] (`realFormatOf` in place of `withRealFormat`).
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

  // PNG: сигнатура 8 байт, затем чанк IHDR (13 байт данных) — ширина и высота по 4 байта. Первым стоит не он —
  // это не PNG, который кто-то прочитает.
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) {
      return null;
    }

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

      // У TEM и RSTn нет длины: прочитав её, мы разбирали бы не те байты, что декодер, и подложенный
      // «кадр 16×16» прятал бы настоящий на сотни мегапикселей (23.12.2026).
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }

      // Второе начало, конец или пиксели до размера кадра, служебный ноль, неизвестный маркер — файл с подвохом.
      if (marker < 0xc0 || (marker >= 0xd8 && marker <= 0xda)) {
        return null;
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

/** Столько первых байт хватает, чтобы узнать формат (у HEIC и AVIF — вместе со списком марок). */
const SIGNATURE_LENGTH = 64;

const HEIF_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs", "mif1", "msf1"]);
const AVIF_BRANDS = new Set(["avif", "avis"]);

const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".heic": "image/heic",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".tif": "image/tiff"
};

/** Расширение, которое файлу положено по содержимому (первые байты); null — ни один из наших форматов. */
export function extensionByContent(bytes: Uint8Array): string | null {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

  if (text(0, 3) === "\xff\xd8\xff") return ".jpg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return ".png";
  if (text(0, 5) === "%PDF-") return ".pdf";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return ".webp";
  if (text(0, 6) === "GIF87a" || text(0, 6) === "GIF89a") return ".gif";
  if (text(0, 4) === "II*\0" || text(0, 4) === "MM\0*") return ".tif";

  // HEIC и AVIF — один контейнер: различают их марки в первом блоке. «mif1» есть у обоих, поэтому AVIF раньше.
  if (text(4, 8) === "ftyp") {
    const end = Math.min(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0), bytes.length);
    const brands: string[] = [];

    for (let offset = 8; offset + 4 <= end; offset += 4) {
      brands.push(text(offset, offset + 4));
    }

    if (brands.some((brand) => AVIF_BRANDS.has(brand))) return ".avif";
    if (brands.some((brand) => HEIF_BRANDS.has(brand))) return ".heic";
  }

  return null;
}

/**
 * Имя и тип файла, которые отвечают содержимому. Картинки из мессенджеров и браузеров часто лежат под
 * чужим расширением (PNG или WEBP внутри «фото.jpg»): по нему сервер отклонял всю пачку, хотя сами фото годные
 * (проверка 22.12.2026). recognized: false — содержимое не похоже ни на один наш формат, имя прежнее.
 *
 * [MOBILE] The site's `withRealFormat(file: File)` over a name, a type and the first `SIGNATURE_LENGTH` bytes:
 * React Native has no usable `File`.
 */
export function realFormatOf(name: string, mimeType: string, head: Uint8Array): { name: string; mimeType: string; recognized: boolean } {
  const real = extensionByContent(head.subarray(0, SIGNATURE_LENGTH));

  if (!real) {
    return { name, mimeType, recognized: false };
  }

  const current = solutionFileExtension(name);
  const realMimeType = MIME_BY_EXTENSION[real];
  const nameFits = KIND_BY_EXTENSION[current] === KIND_BY_EXTENSION[real];

  if (nameFits && (mimeType === "" || mimeType === realMimeType)) {
    return { name, mimeType, recognized: true };
  }

  // Известное расширение заменяем, а «скан от 12.03» и «image.jpg_large» дополняем.
  const base = KIND_BY_EXTENSION[current] ? name.slice(0, -current.length) : name;

  return { name: nameFits ? name : `${base}${real}`, mimeType: realMimeType, recognized: true };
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

/**
 * Порции не тяжелее maxBytes, по порядку: пачку крупнее сервер отклоняет целиком. Файл, который и один
 * больше предела, остаётся отдельной порцией — почему он не подошёл, скажет отправка.
 */
export function splitBySize<T extends { file: { size: number } }>(entries: T[], maxBytes: number): T[][] {
  const parts: T[][] = [];
  let bytes = 0;

  for (const entry of entries) {
    if (parts.length === 0 || bytes + entry.file.size > maxBytes) {
      parts.push([]);
      bytes = 0;
    }

    parts[parts.length - 1].push(entry);
    bytes += entry.file.size;
  }

  return parts;
}
