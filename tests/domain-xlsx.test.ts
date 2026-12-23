// Ported from the site (tests/xlsx.test.ts): the same cases against the ported module.
// [MOBILE] The reader accepts entries stored without compression (method 0), which is all the app writes;
// `attachmentDisposition` is not ported; `encodeUtf8` and `encodeBase64` are the app's own.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildXlsx,
  columnName,
  crc32,
  encodeBase64,
  encodeUtf8,
  escapeXml,
  excelDaySerial,
  sheetNames,
  zipFiles
} from "@/domain/xlsx";

/** Разбор ZIP обратно: центральный каталог → локальные записи → распакованные файлы с проверкой CRC. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;

  assert.equal(view.getUint32(end, true), 0x06054b50, "конец центрального каталога");

  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  const decoder = new TextDecoder();

  for (let index = 0; index < count; index += 1) {
    assert.equal(view.getUint32(offset, true), 0x02014b50, "запись центрального каталога");

    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));

    assert.equal(view.getUint32(localOffset, true), 0x04034b50, "локальный заголовок");

    const localNameLength = view.getUint16(localOffset + 26, true);
    const extraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + extraLength;
    const data = bytes.subarray(start, start + compressedSize);

    // [MOBILE] Stored: no compression, both sizes equal, in the local header too.
    assert.equal(method, 0);
    assert.equal(view.getUint16(localOffset + 8, true), 0);
    assert.equal(compressedSize, size);
    assert.equal(data.length, size);
    assert.equal(crc32(data), crc, `CRC ${name}`);
    files.set(name, decoder.decode(data));
    offset += 46 + nameLength;
  }

  return files;
}

test("crc32: контрольное значение стандарта", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  assert.equal(crc32(new Uint8Array()), 0);
});

test("zipFiles: архив читается обратно, имена в UTF-8", () => {
  const files = unzip(zipFiles([{ name: "a.txt", data: new TextEncoder().encode("привет") }]));

  assert.equal(files.get("a.txt"), "привет");
});

test("columnName, sheetNames, escapeXml", () => {
  assert.deepEqual([1, 26, 27, 52, 703].map(columnName), ["A", "Z", "AA", "AZ", "AAA"]);
  assert.deepEqual(sheetNames(["По учителям", "a/b:c", "", "По учителям", "x".repeat(40)]), [
    "По учителям",
    "a b c",
    "Sheet3",
    "По учителям (2)",
    "x".repeat(31)
  ]);
  assert.equal(escapeXml(`<b>"Tom" & 'Jerry'</b>`), "&lt;b&gt;&quot;Tom&quot; &amp; 'Jerry'&lt;/b&gt;");
  // Управляющие символы XML 1.0 не допускает — вырезаются, перевод строки остаётся.
  assert.equal(escapeXml("a\u0001b\nc\u0008"), "ab\nc");
});

test("buildXlsx: листы, числа числами, строки, жирная шапка, закрепление и автофильтр", () => {
  const files = unzip(
    buildXlsx([
      {
        name: "Часы",
        rows: [["Заголовок"], [], ["Учитель", "Часов"], ["Анна", 1.5], ["Борис", 12], [], ["Примечание"]],
        headerRow: 3,
        boldRows: [1],
        columnWidths: [30, 10]
      },
      { name: "Занятия", rows: [["Дата", "Часов"], [excelDaySerial(20_797), { decimal: 50 / 60 }], ["Итого", { decimal: 2.5 }]], headerRow: 1, autoFilter: false, boldRows: [3] }
    ])
  );

  assert.deepEqual(
    [...files.keys()].sort(),
    [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml"
    ]
  );

  const workbook = files.get("xl/workbook.xml")!;

  assert.match(workbook, /<sheet name="Часы" sheetId="1" r:id="rId1"\/>/);
  assert.match(workbook, /<sheet name="Занятия" sheetId="2" r:id="rId2"\/>/);
  // Автофильтр — до первой пустой строки под шапкой: примечание под таблицей в него не входит.
  assert.match(workbook, /_xlnm\._FilterDatabase" localSheetId="0" hidden="1">'Часы'!\$A\$3:\$B\$5</);
  assert.doesNotMatch(workbook, /localSheetId="1"/);

  const sheet = files.get("xl/worksheets/sheet1.xml")!;

  assert.match(sheet, /<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(sheet, /<col min="1" max="1" width="30" customWidth="1"\/>/);
  assert.match(sheet, /<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Заголовок<\/t><\/is><\/c>/);
  assert.match(sheet, /<c r="B3" t="inlineStr" s="1">/);
  assert.match(sheet, /<c r="B4"><v>1\.5<\/v><\/c>/);
  assert.match(sheet, /<c r="B5"><v>12<\/v><\/c>/);
  assert.match(sheet, /<autoFilter ref="A3:B5"\/>/);

  const lessons = files.get("xl/worksheets/sheet2.xml")!;

  // Дата — числом со стилем короткой даты; у листа без автофильтра его нет.
  assert.match(lessons, /<c r="A2" s="2"><v>46366<\/v><\/c>/);
  // Часы — точным числом со стилем «0,00»; в жирной строке итога — жирный вариант того же формата.
  assert.match(lessons, /<c r="B2" s="3"><v>0\.8333333333333334<\/v><\/c>/);
  assert.match(lessons, /<c r="B3" s="4"><v>2\.5<\/v><\/c>/);
  assert.match(files.get("xl/styles.xml")!, /<xf numFmtId="2" fontId="1"/);
  assert.doesNotMatch(lessons, /autoFilter/);
  assert.match(files.get("xl/styles.xml")!, /numFmtId="14"/);
  assert.match(files.get("[Content_Types].xml")!, /\/xl\/worksheets\/sheet2\.xml/);
});

test("[MOBILE] encodeUtf8: байты как у TextEncoder — кириллица, пара суррогатов, одинокий суррогат", () => {
  for (const text of ["", "abc", "Часы занятий — 2,5 ч", "₽ и €", "😀 Илья", "a\ud800b", "\udc00", "конец\ud83d"]) {
    assert.deepEqual([...encodeUtf8(text)], [...new TextEncoder().encode(text)], JSON.stringify(text));
  }
});

test("[MOBILE] encodeBase64: как btoa, с любым остатком от деления на три", () => {
  const bytes = Uint8Array.from({ length: 259 }, (_, index) => (index * 37 + 11) % 256);

  for (const length of [0, 1, 2, 3, 4, 5, 6, 256, 257, 258, 259]) {
    assert.equal(encodeBase64(bytes.subarray(0, length)), btoa(String.fromCharCode(...bytes.subarray(0, length))), String(length));
  }
});
