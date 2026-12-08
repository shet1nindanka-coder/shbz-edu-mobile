// Ported from the site (tests/solution-photo-format.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  classifySolutionFile,
  isPreviewableSolutionPhoto,
  isServerConvertible,
  readImageSize,
  solutionFileProblems,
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
  assert.equal(readImageSize(new Uint8Array([0xff, 0xd8, 0xff])), null);
});
