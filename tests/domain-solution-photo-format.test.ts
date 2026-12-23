// Ported from the site (tests/solution-photo-format.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  classifySolutionFile,
  extensionByContent,
  isPreviewableSolutionPhoto,
  isServerConvertible,
  readImageSize,
  realFormatOf,
  solutionFileProblems,
  splitBySize,
  toJpegFileName
} from "@/domain/solution-photo-format";

test("classifySolutionFile: расширение главнее MIME и не зависит от регистра", () => {
  assert.equal(classifySolutionFile("IMG_0042.JPG", ""), "jpeg");
  assert.equal(classifySolutionFile("scan.jpeg", "image/jpeg"), "jpeg");
  assert.equal(classifySolutionFile("shot.png", "image/png"), "png");
  assert.equal(classifySolutionFile("notes.PDF", "application/octet-stream"), "pdf");
  assert.equal(classifySolutionFile("IMG_0042.HEIC", ""), "heif");
  assert.equal(classifySolutionFile("photo.webp", "image/webp"), "image");
  assert.equal(classifySolutionFile("frame.tiff", ""), "image");
});

test("classifySolutionFile: без расширения решает MIME", () => {
  assert.equal(classifySolutionFile("blob", "image/jpeg"), "jpeg");
  assert.equal(classifySolutionFile("blob", "image/heic"), "heif");
  assert.equal(classifySolutionFile("blob", "application/pdf"), "pdf");
  assert.equal(classifySolutionFile("blob", "image/x-new-format"), "image");
});

test("classifySolutionFile: не картинки и SVG не принимаются", () => {
  assert.equal(classifySolutionFile("solution.docx", ""), "unsupported");
  assert.equal(classifySolutionFile("blob", "text/plain"), "unsupported");
  assert.equal(classifySolutionFile("blob", "image/svg+xml"), "unsupported");
});

test("isServerConvertible: HEIC и WEBP сервер переведёт сам, PDF и BMP — нет", () => {
  assert.equal(isServerConvertible("IMG_1.HEIC"), true);
  assert.equal(isServerConvertible("a.webp"), true);
  assert.equal(isServerConvertible("a.pdf"), false);
  assert.equal(isServerConvertible("a.bmp"), false);
});

test("toJpegFileName: меняет расширение и нумерует страницы PDF", () => {
  assert.equal(toJpegFileName("IMG_0042.HEIC"), "IMG_0042.jpg");
  assert.equal(toJpegFileName("scan.pdf", 2), "scan-p2.jpg");
  assert.equal(toJpegFileName("noext"), "noext.jpg");
  assert.equal(toJpegFileName(".hidden"), ".hidden.jpg");
  assert.equal(toJpegFileName("  "), "photo.jpg");
});

const problemTexts = {
  fileRejected: "Не подходит: {names}.",
  fileUnreadable: "Не открылось: {names}.",
  pdfPagesSkipped: "Не вошло {count}.",
  pageForms: ["{n} страница", "{n} страницы", "{n} страниц"]
};

test("solutionFileProblems: по фразе на причину, страницы PDF — с формой слова", () => {
  assert.deepEqual(
    solutionFileProblems({ rejected: ["a.docx", "b.txt"], unreadable: ["bad.pdf"], pdfPagesSkipped: 2 }, problemTexts, "ru"),
    ["Не подходит: a.docx, b.txt.", "Не открылось: bad.pdf.", "Не вошло 2 страницы."]
  );
  assert.deepEqual(solutionFileProblems({ rejected: [], unreadable: [], pdfPagesSkipped: 0 }, problemTexts, "ru"), []);
});

test("isPreviewableSolutionPhoto: превью только у PNG/JPEG", () => {
  assert.equal(isPreviewableSolutionPhoto("a.jpg", "image/jpeg"), true);
  assert.equal(isPreviewableSolutionPhoto("blob", "image/png"), true);
  assert.equal(isPreviewableSolutionPhoto("IMG_1.HEIC", ""), false);
});

test("readImageSize: размер кадра PNG и JPEG по заголовку, без распаковки", () => {
  // [MOBILE] no `sharp` in the app: hand-built headers instead of encoded images.
  const png = new Uint8Array(33);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(png.buffer).setUint32(16, 37);
  new DataView(png.buffer).setUint32(20, 21);
  // SOI, an APP0 segment (length 16), then SOF0 with height 480 and width 640.
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...new Array<number>(14).fill(0),
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0
  ]);

  assert.deepEqual(readImageSize(new Uint8Array(png)), { width: 37, height: 21 });
  assert.deepEqual(readImageSize(new Uint8Array(jpeg)), { width: 640, height: 480 });
  // Лёгкий PNG с огромным кадром: заголовок честно говорит 14000 × 10000.
  const header = new Uint8Array(png.subarray(0, 33));
  new DataView(header.buffer).setUint32(16, 14_000);
  new DataView(header.buffer).setUint32(20, 10_000);
  assert.deepEqual(readImageSize(header), { width: 14_000, height: 10_000 });
  // Не картинка или обрывок — null, решать будет сервер.
  assert.equal(readImageSize(new Uint8Array([1, 2, 3, 4])), null);

  // Маркеры без длины не прячут настоящий кадр: декодер их пропускает, и мы тоже.
  const start = [0xff, 0xd8];
  const frame = (side: number) => [0xff, 0xc0, 0x00, 0x11, 0x08, side >> 8, side & 255, side >> 8, side & 255, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const decoy = [0x00, 0x06, 0xff, 0xfe, 0x00, 0x15, ...frame(16)];
  const real = { width: 22_000, height: 22_000 };
  assert.deepEqual(readImageSize(new Uint8Array([...start, 0xff, 0x01, ...frame(22_000)])), real);
  assert.deepEqual(readImageSize(new Uint8Array([...start, 0xff, 0xd0, 0xff, 0xd7, ...frame(22_000)])), real);
  assert.equal(readImageSize(new Uint8Array([...start, 0xff, 0x01, ...decoy, ...frame(22_000)])), null);
  assert.equal(readImageSize(new Uint8Array([...start, 0xff, 0x00, ...decoy, ...frame(22_000)])), null);

  for (const marker of [0xd8, 0xd9, 0xda, 0x02]) {
    assert.equal(readImageSize(new Uint8Array([...start, 0xff, marker, 0x00, 0x04, 0, 0, ...frame(16)])), null);
  }

  // PNG, у которого первым стоит не IHDR, никто не прочитает.
  const shuffled = new Uint8Array(png);
  shuffled[12] = 0x74;
  assert.equal(readImageSize(shuffled), null);
  assert.equal(readImageSize(new Uint8Array([0xff, 0xd8, 0xff])), null);
});

// [MOBILE] no `sharp`: the first 64 bytes of real 8 × 6 files (the HEIC head is the site's tests/fixtures/solution.heic).
const bytesOf = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));
const ascii = (value: string) => new TextEncoder().encode(value);
const HEAD = {
  jpeg: bytesOf("ffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720"),
  png: bytesOf("89504e470d0a1a0a0000000d4948445200000008000000060802000000716748ac0000001449444154789c63fcffff3f0336c08455944e1200be6d03091c5808"),
  webp: bytesOf("52494646240000005745425056503820180000003001009d012a0800060001402625a400037000fefcf40000"),
  gif: bytesOf("47494638376108000600810000ffffff0000000000000000002c000000000800060000080e0001081c48b0a0c18308130e0c08003b"),
  tiff: bytesOf("49492a00080000000a00000104000100000008000000010104000100000006000000020103000300000086000000030103000100000001000000060103000100"),
  avif: bytesOf("00000020667479706176696600000000617669666d6966316d6961664d413142000000eb6d657461000000000000002168646c72000000000000000070696374"),
  heic: bytesOf("000000246674797068656963000000006d6966314d6950726d6961664d69484268656963000001846d657461000000000000002168646c720000000000000000"),
  pdf: ascii("%PDF-1.7 …")
};

test("extensionByContent: формат узнаётся по первым байтам", () => {
  const contents: [string, Uint8Array][] = [
    [".jpg", HEAD.jpeg],
    [".png", HEAD.png],
    [".webp", HEAD.webp],
    [".gif", HEAD.gif],
    [".tif", HEAD.tiff],
    [".avif", HEAD.avif],
    [".heic", HEAD.heic],
    [".pdf", HEAD.pdf]
  ];

  for (const [extension, bytes] of contents) {
    assert.equal(extensionByContent(bytes), extension);
  }

  // Текст, обрывок, видео с iPhone (тот же контейнер, что у HEIC) и пустой файл — не наши форматы.
  const video = new Uint8Array([0, 0, 0, 20, ...ascii("ftypqt  "), 0, 0, 0, 0, ...ascii("qt  ")]);

  for (const bytes of [ascii("это не картинка"), new Uint8Array([0xff, 0xd8]), video, new Uint8Array()]) {
    assert.equal(extensionByContent(bytes), null);
  }
});

test("realFormatOf: чужое расширение меняется на настоящее, верное имя остаётся тем же", () => {
  const named = (head: Uint8Array, name: string, type: string) => {
    const result = realFormatOf(name, type, head);

    return [result.name, result.mimeType, result.recognized];
  };

  assert.deepEqual(named(HEAD.png, "Скриншот.jpg", "image/jpeg"), ["Скриншот.png", "image/png", true]);
  assert.deepEqual(named(HEAD.webp, "фото.JPG", "image/jpeg"), ["фото.webp", "image/webp", true]);
  assert.deepEqual(named(HEAD.heic, "IMG_1.jpg", "image/jpeg"), ["IMG_1.heic", "image/heic", true]);
  // Нет расширения или оно неизвестное — настоящее дописывается, имя не обрезается.
  assert.deepEqual(named(HEAD.jpeg, "скан от 12.03", ""), ["скан от 12.03.jpg", "image/jpeg", true]);
  assert.deepEqual(named(HEAD.jpeg, "image.jpg_large", ""), ["image.jpg_large.jpg", "image/jpeg", true]);
  // Имя верное, а тип чужой: правится только тип.
  assert.deepEqual(named(HEAD.jpeg, "a.jpeg", "image/png"), ["a.jpeg", "image/jpeg", true]);
  assert.deepEqual(named(HEAD.jpeg, "p1.JPEG", "image/jpeg"), ["p1.JPEG", "image/jpeg", true]);
  // Содержимое ни на что не похоже — имя и тип прежние.
  assert.deepEqual(named(ascii("это не картинка"), "broken.jpg", "image/jpeg"), ["broken.jpg", "image/jpeg", false]);
});

test("splitBySize: порции не тяжелее предела, порядок сохраняется, слишком большой файл — сам по себе", () => {
  const entries = [6, 6, 4, 20, 3].map((size, index) => ({ id: index, file: { size } }));
  const ids = (parts: typeof entries[]) => parts.map((part) => part.map((entry) => entry.id));

  assert.deepEqual(ids(splitBySize(entries, 15)), [[0, 1], [2], [3], [4]]);
  assert.deepEqual(ids(splitBySize(entries.slice(0, 2), 15)), [[0, 1]]);
  assert.deepEqual(splitBySize([], 15), []);
});
