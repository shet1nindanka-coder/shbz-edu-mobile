// Ported 1:1 from the site (lib/xlsx.ts) — only what a phone lacks differs. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - there is no DEFLATE in Hermes, so the entries of the ZIP are stored (method 0, both sizes equal), which the format
//   allows (95-sync-developer D10);
// - the UTF-8 bytes come from a local encoder: `TextEncoder` is not assumed;
// - `encodeBase64` is new (the file travels as a `data:` URI), `attachmentDisposition` is not ported (an HTTP header).
// Area-only file of the statistics (96 R41): imported by path.

/*
 * Минимальная книга Excel (.xlsx) без сторонних библиотек: несколько листов, строки и числа,
 * жирные строки (заголовок, итог), ширина колонок, закреплённая шапка и автофильтр. Хватает
 * выгрузки часов учителей (lib/teacher-hours-export.ts). Числа пишутся числами — суммы и фильтры в
 * Excel, Numbers и Google Таблицах работают сразу, без «текст вместо числа», как бывает с CSV.
 *
 * Строки идут как inlineStr (без sharedStrings), стилей два: обычный и жирный. Пакет — ZIP без
 * сжатия [MOBILE]. Тесты — tests/domain-xlsx.test.ts (разбирают архив обратно и сверяют CRC).
 */

/** Дата — серийный номер дня Excel (1 января 1970 = 25569); показывается коротким форматом языка Excel. */
export type XlsxDate = { date: number };

/**
 * Число без округления, показанное с двумя знаками («0,83» за 50 минут). В ячейке остаётся точное
 * значение: сумма часов в Excel совпадает с итогом, а не набегает копейками от округления строк.
 */
export type XlsxDecimal = { decimal: number };

export type XlsxCell = string | number | XlsxDate | XlsxDecimal | null | undefined;

/** Серийный номер Excel для номера суток от 1 января 1970 (zonedDayNumber): даты сортируются как даты. */
export function excelDaySerial(dayNumber: number): XlsxDate {
  return { date: dayNumber + 25_569 };
}

export type XlsxSheet = {
  /** Имя листа: до 31 символа, без : \ / ? * [ ] — лишнее заменяется, длинное обрезается. */
  name: string;
  rows: XlsxCell[][];
  /** Строка шапки таблицы (с 1): жирная, закрепляется при прокрутке. */
  headerRow?: number;
  /** Автофильтр на шапке (по умолчанию да). У сводки с итоговой строкой — нет: сортировка унесла бы итог. */
  autoFilter?: boolean;
  /** Ещё жирные строки (с 1): заголовок листа, итог. */
  boldRows?: readonly number[];
  /** Ширина колонок в символах. */
  columnWidths?: readonly number[];
};

const MAX_CELL_TEXT = 32_767;

/** Символы, которых не может быть в XML 1.0, — вырезаются, иначе Excel не откроет файл. */
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function escapeXml(value: string): string {
  return value
    .replace(INVALID_XML_CHARS, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 1 → A, 26 → Z, 27 → AA. */
export function columnName(index: number): string {
  let name = "";
  let rest = index;

  while (rest > 0) {
    const remainder = (rest - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    rest = Math.floor((rest - 1) / 26);
  }

  return name;
}

/** Имя листа по правилам Excel; повторы получают « (2)», « (3)». */
export function sheetNames(names: readonly string[]): string[] {
  const used = new Set<string>();

  return names.map((raw, index) => {
    const base = (raw.replace(/[:\\/?*[\]]/g, " ").replace(/\s+/g, " ").trim() || `Sheet${index + 1}`).slice(0, 31);
    let name = base;
    let counter = 2;

    while (used.has(name.toLowerCase())) {
      const suffix = ` (${counter})`;
      name = `${base.slice(0, 31 - suffix.length)}${suffix}`;
      counter += 1;
    }

    used.add(name.toLowerCase());

    return name;
  });
}

function cellXml(value: XlsxCell, ref: string, bold: boolean): string {
  const style = bold ? ' s="1"' : "";

  if (value && typeof value === "object") {
    if ("decimal" in value) {
      return Number.isFinite(value.decimal) ? `<c r="${ref}" s="${bold ? 4 : 3}"><v>${value.decimal}</v></c>` : "";
    }

    return Number.isFinite(value.date) ? `<c r="${ref}" s="2"><v>${value.date}</v></c>` : "";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? `<c r="${ref}"${style}><v>${value}</v></c>` : "";
  }

  if (value === null || value === undefined || value === "") {
    return bold ? `<c r="${ref}"${style}/>` : "";
  }

  const text = escapeXml(value.length > MAX_CELL_TEXT ? value.slice(0, MAX_CELL_TEXT) : value);

  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${text}</t></is></c>`;
}

function widestRow(rows: readonly XlsxCell[][]) {
  return rows.reduce((max, row) => Math.max(max, row.length), 0);
}

function hasAutoFilter(sheet: XlsxSheet) {
  return Boolean(sheet.headerRow && sheet.headerRow <= sheet.rows.length && sheet.autoFilter !== false);
}

function sheetXml(sheet: XlsxSheet): string {
  const bold = new Set([...(sheet.boldRows ?? []), ...(sheet.headerRow ? [sheet.headerRow] : [])]);
  const width = Math.max(1, widestRow(sheet.rows));
  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
  ];

  if (sheet.headerRow && sheet.headerRow < sheet.rows.length) {
    parts.push(
      `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.headerRow}" topLeftCell="A${sheet.headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    );
  } else {
    parts.push('<sheetViews><sheetView workbookViewId="0"/></sheetViews>');
  }

  parts.push('<sheetFormatPr defaultRowHeight="15"/>');

  if (sheet.columnWidths?.length) {
    parts.push(
      `<cols>${sheet.columnWidths
        .map((columnWidth, index) => `<col min="${index + 1}" max="${index + 1}" width="${Math.max(4, columnWidth)}" customWidth="1"/>`)
        .join("")}</cols>`
    );
  }

  parts.push("<sheetData>");

  sheet.rows.forEach((row, rowIndex) => {
    const rowNumber = rowIndex + 1;
    const isBold = bold.has(rowNumber);
    const cells = row.map((value, columnIndex) => cellXml(value, `${columnName(columnIndex + 1)}${rowNumber}`, isBold)).join("");

    parts.push(`<row r="${rowNumber}">${cells}</row>`);
  });

  parts.push("</sheetData>");

  if (hasAutoFilter(sheet)) {
    parts.push(`<autoFilter ref="${autoFilterRange(sheet, width)}"/>`);
  }

  parts.push("</worksheet>");

  return parts.join("");
}

function autoFilterRange(sheet: XlsxSheet, width: number) {
  const header = sheet.headerRow ?? 1;
  const last = Math.max(header, lastFilledRow(sheet, header));

  return `A${header}:${columnName(width)}${last}`;
}

/** Последняя строка таблицы под шапкой: до первой пустой строки (под таблицей бывают примечания). */
function lastFilledRow(sheet: XlsxSheet, header: number) {
  let last = header;

  for (let index = header; index < sheet.rows.length; index += 1) {
    const row = sheet.rows[index];

    if (!row.some((value) => value !== null && value !== undefined && value !== "")) {
      break;
    }

    last = index + 1;
  }

  return last;
}

function quoteSheetName(name: string) {
  return `'${name.replace(/'/g, "''")}'`;
}

function workbookXml(sheets: readonly XlsxSheet[], names: readonly string[]) {
  const definedNames = sheets
    .map((sheet, index) => {
      if (!hasAutoFilter(sheet)) {
        return "";
      }

      const [start, end] = autoFilterRange(sheet, Math.max(1, widestRow(sheet.rows))).split(":");
      const absolute = (ref: string) => ref.replace(/^([A-Z]+)(\d+)$/, "$$$1$$$2");

      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${index}" hidden="1">${escapeXml(
        `${quoteSheetName(names[index])}!${absolute(start)}:${absolute(end)}`
      )}</definedName>`;
    })
    .join("");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<bookViews><workbookView/></bookViews>',
    `<sheets>${names.map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("")}</sheets>`,
    definedNames ? `<definedNames>${definedNames}</definedNames>` : "",
    "</workbook>"
  ].join("");
}

const STYLES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>',
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>',
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
  // 0 — обычная, 1 — жирная, 2 — дата (встроенный формат 14: короткая дата на языке Excel),
  // 3 и 4 — число с двумя знаками (встроенный формат 2, «0,00»), обычное и жирное.
  '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs>',
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
  "</styleSheet>"
].join("");

function contentTypesXml(sheetCount: number) {
  const sheets = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join("");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    sheets,
    "</Types>"
  ].join("");
}

const ROOT_RELS_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
  "</Relationships>"
].join("");

function workbookRelsXml(sheetCount: number) {
  const sheets = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  ).join("");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    sheets,
    `<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    "</Relationships>"
  ].join("");
}

/* ── Байты ────────────────────────────────────────────────────────────────── */

/** [MOBILE] UTF-8 bytes of a text; a lone surrogate becomes U+FFFD, like `TextEncoder`. */
export function encodeUtf8(text: string): Uint8Array {
  const bytes: number[] = [];

  for (let index = 0; index < text.length; index += 1) {
    let code = text.charCodeAt(index);

    if (code >= 0xd800 && code <= 0xdfff) {
      const next = code < 0xdc00 ? text.charCodeAt(index + 1) : Number.NaN;

      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        index += 1;
      } else {
        code = 0xfffd;
      }
    }

    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  return Uint8Array.from(bytes);
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** [MOBILE] Base64 of the bytes, padded: the workbook travels as `data:…;base64,…` (`btoa` takes no bytes). */
export function encodeBase64(bytes: Uint8Array): string {
  const parts: string[] = [];

  for (let index = 0; index < bytes.length; index += 3) {
    const left = bytes.length - index;
    const group = (bytes[index] << 16) | ((left > 1 ? bytes[index + 1] : 0) << 8) | (left > 2 ? bytes[index + 2] : 0);

    parts.push(
      BASE64_ALPHABET[(group >> 18) & 63] +
        BASE64_ALPHABET[(group >> 12) & 63] +
        (left > 1 ? BASE64_ALPHABET[(group >> 6) & 63] : "=") +
        (left > 2 ? BASE64_ALPHABET[group & 63] : "=")
    );
  }

  return parts.join("");
}

/* ── ZIP ──────────────────────────────────────────────────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let n = 0; n < 256; n += 1) {
    let c = n;

    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }

    table[n] = c >>> 0;
  }

  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;

  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

/** Дата и время записей архива — 1 января 1980 (начало эпохи ZIP): файл одинаков при одинаковых данных. */
const DOS_TIME = 0;
const DOS_DATE = 0x21;

export function zipFiles(files: readonly { name: string; data: Uint8Array }[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = encodeUtf8(file.name);
    const crc = crc32(file.data);
    // [MOBILE] Stored as it is (method 0): the compressed size equals the size.
    const stored = file.data;
    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);

    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true); // имена в UTF-8
    localView.setUint16(8, 0, true); // stored
    localView.setUint16(10, DOS_TIME, true);
    localView.setUint16(12, DOS_DATE, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, stored.length, true);
    localView.setUint32(22, file.data.length, true);
    localView.setUint16(26, name.length, true);
    localView.setUint16(28, 0, true);
    local.set(name, 30);
    chunks.push(local, stored);

    const entry = new Uint8Array(46 + name.length);
    const entryView = new DataView(entry.buffer);

    entryView.setUint32(0, 0x02014b50, true);
    entryView.setUint16(4, 20, true);
    entryView.setUint16(6, 20, true);
    entryView.setUint16(8, 0x0800, true);
    entryView.setUint16(10, 0, true);
    entryView.setUint16(12, DOS_TIME, true);
    entryView.setUint16(14, DOS_DATE, true);
    entryView.setUint32(16, crc, true);
    entryView.setUint32(20, stored.length, true);
    entryView.setUint32(24, file.data.length, true);
    entryView.setUint16(28, name.length, true);
    entryView.setUint32(42, offset, true);
    entry.set(name, 46);
    central.push(entry);

    offset += local.length + stored.length;
  }

  const centralSize = central.reduce((sum, entry) => sum + entry.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);

  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);

  const all = [...chunks, ...central, end];
  const result = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let position = 0;

  for (const part of all) {
    result.set(part, position);
    position += part.length;
  }

  return result;
}

/** Книга .xlsx из листов. */
export function buildXlsx(sheets: readonly XlsxSheet[]): Uint8Array {
  const list = sheets.length > 0 ? sheets : [{ name: "Sheet1", rows: [] }];
  const names = sheetNames(list.map((sheet) => sheet.name));

  return zipFiles([
    { name: "[Content_Types].xml", data: encodeUtf8(contentTypesXml(list.length)) },
    { name: "_rels/.rels", data: encodeUtf8(ROOT_RELS_XML) },
    { name: "xl/workbook.xml", data: encodeUtf8(workbookXml(list, names)) },
    { name: "xl/_rels/workbook.xml.rels", data: encodeUtf8(workbookRelsXml(list.length)) },
    { name: "xl/styles.xml", data: encodeUtf8(STYLES_XML) },
    ...list.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: encodeUtf8(sheetXml(sheet)) }))
  ]);
}

export const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
