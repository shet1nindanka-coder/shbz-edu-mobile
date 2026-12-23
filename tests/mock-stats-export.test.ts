// The Excel file of the teachers' hours (95-sync-developer §3.5, D10): `stats.exportTeacherHours` builds a real workbook from
// the same report as the page. The file is unzipped here and its sums are compared with the page's figures.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "@/api/errors";
import type { DownloadedFile } from "@/api/types";
import { XLSX_CONTENT_TYPE, crc32 } from "@/domain/xlsx";
import { createTestMock, type TestMock } from "@/mock/testing";

async function asDeveloper(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  return mock;
}

/** The entries of a ZIP whose files are stored as they are. */
function unzip(file: DownloadedFile): Map<string, string> {
  const [head, body] = file.uri.split(",");
  assert.equal(head, `data:${XLSX_CONTENT_TYPE};base64`);
  const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  const files = new Map<string, string>();
  const decoder = new TextDecoder();
  let offset = view.getUint32(end + 16, true);
  for (let index = 0; index < view.getUint16(end + 10, true); index += 1) {
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const local = view.getUint32(offset + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true);
    const data = bytes.subarray(start, start + size);
    assert.equal(crc32(data), view.getUint32(offset + 16, true));
    files.set(decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)), decoder.decode(data));
    offset += 46 + nameLength;
  }
  return files;
}

type Cell = string | number | null;
const unescapeXml = (text: string) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** The rows of a sheet: numbers as numbers, texts as texts, an empty cell as null. */
function sheetRows(xml: string): Cell[][] {
  return [...xml.matchAll(/<row r="\d+">(.*?)<\/row>/gs)].map(([, row]) => {
    const cells: Cell[] = [];
    for (const [, column, attributes, content] of row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const index = column.charCodeAt(0) - 65;
      while (cells.length < index) cells.push(null);
      const text = /<t[^>]*>(.*?)<\/t>/s.exec(content ?? "")?.[1];
      const value = /<v>(.*?)<\/v>/.exec(content ?? "")?.[1];
      cells.push(attributes.includes("inlineStr") ? unescapeXml(text ?? "") : value === undefined ? null : Number(value));
    }
    return cells;
  });
}

const sheets = (file: DownloadedFile) => {
  const files = unzip(file);
  return { workbook: files.get("xl/workbook.xml")!, summary: sheetRows(files.get("xl/worksheets/sheet1.xml")!), lessons: sheetRows(files.get("xl/worksheets/sheet2.xml")!) };
};
const close = (actual: Cell | undefined, expected: number, message?: string) =>
  assert.ok(typeof actual === "number" && Math.abs(actual - expected) < 1e-9, `${message ?? ""} ${String(actual)} ≠ ${expected}`);

describe("stats.exportTeacherHours", () => {
  it("is a workbook of two sheets named after the period", async () => {
    const mock = await asDeveloper();
    const file = await mock.api.stats.exportTeacherHours();
    assert.equal(file.fileName, "Часы занятий 2026-11-01 — 2026-11-16.xlsx");
    const { workbook, summary, lessons } = sheets(file);
    assert.match(workbook, /<sheet name="По учителям"/);
    assert.match(workbook, /<sheet name="Занятия"/);
    assert.equal(String(summary[0][0]).replace(/\u202f/g, " "), "Часы занятий: 1–16 ноября 2026 г.");
    assert.equal(lessons[2].length, 13);
    // The platform total must stay the last row: no filter on the summary, one on the lessons.
    assert.match(workbook, /localSheetId="1"/);
    assert.doesNotMatch(workbook, /localSheetId="0"/);
  });

  it("the total of the platform equals the page; the sum of a teacher's lessons equals his row", async () => {
    const mock = await asDeveloper();
    for (const period of ["month", "week", "prev-week", "prev-month"] as const) {
      const { hours } = await mock.api.stats.getPlatformStatistics({ period });
      const { summary, lessons } = sheets(await mock.api.stats.exportTeacherHours({ period }));
      const total = summary.find((row) => row[0] === "Итого по платформе")!;
      close(total[5], hours.total.all.minutes / 60, period);
      assert.equal(total[6], hours.total.all.lessons, period);
      const body = lessons.slice(3);
      for (const row of hours.rows) {
        const name = row.isDeveloper ? `${row.name} (разработчик)` : row.name;
        close(summary.find((line) => line[0] === name)?.[5], row.total.minutes / 60, `${period} ${name}`);
        close(
          body.filter((line) => line[2] === row.name).reduce((sum, line) => sum + Number(line[5]), 0),
          row.total.minutes / 60,
          `${period} ${name}, lessons`,
        );
      }
      for (const teacher of hours.idleTeachers) assert.deepEqual(summary.find((line) => line[0] === teacher.name)?.slice(1), [0, 0, 0, 0, 0, 0], period);
    }
  });

  it("a lesson led by two is two lines; one that is not credited says why; one without a leader stands last", async () => {
    const mock = await asDeveloper();
    const { lessons } = sheets(await mock.api.stats.exportTeacherHours());
    const body = lessons.slice(3);
    const linkOf = (id: string) => `https://shbz-edu.ru/developer/lessons/${id}`;
    const coLed = body.filter((row) => row[12] === linkOf("les_held_coled"));
    assert.deepEqual(coLed.map((row) => [row[2], row[10]]), [["Анна Петрова", "Игорь Соколов"], ["Игорь Соколов", "Анна Петрова"]]);
    const unmarked = body.find((row) => row[12] === linkOf("les_unmarked"))!;
    assert.deepEqual(unmarked.slice(4, 10), [45, 0, "нет", "присутствие не отмечено", 1, 0]);
    assert.equal(body.at(-1)?.[2], "— без ведущего");
    // Dates are Excel dates (16 November 2026 = 46342), times are texts of the reader's zone.
    const today = body.find((row) => row[12] === linkOf("les_held_igor"))!;
    assert.equal(today[0], 46_342);
    assert.match(String(today[1]), /^\d{2}:\d{2}$/);
  });

  it("is written in the language of the session", async () => {
    const mock = await asDeveloper();
    mock.setLocale("en");
    const { workbook, summary, lessons } = sheets(await mock.api.stats.exportTeacherHours({ period: "prev-month" }));
    assert.match(workbook, /<sheet name="Lessons"/);
    assert.deepEqual(lessons[2].slice(0, 3), ["Date", "Start", "Teacher"]);
    assert.doesNotMatch(String(summary[0][0]), /[а-яё{}]/i);
  });

  it("ten files a minute; the eleventh is refused with the wait", async () => {
    const mock = await asDeveloper();
    for (let index = 0; index < 10; index += 1) await mock.api.stats.exportTeacherHours({ period: "week" });
    await assert.rejects(
      mock.api.stats.exportTeacherHours({ period: "week" }),
      (error: unknown) => error instanceof ApiError && error.status === 429 && error.code === "rateLimited" && (error.retryAfterSeconds ?? 0) > 0,
    );
    mock.clock.advance(61_000);
    await mock.api.stats.exportTeacherHours({ period: "week" });
  });
});
