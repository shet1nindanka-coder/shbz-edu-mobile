// A file the API answers with, on its way to the share sheet (95-sync-developer §3.5): the pure part of
// `downloadedFileUri` — what is written into the cache, and what is passed on untouched.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseDataUri } from "@/services/files/data-uri";
import { downloadedFileUri as downloadedFileUriOnWeb } from "@/services/files/downloaded-file.web";

describe("parseDataUri", () => {
  it("a text is decoded: the journal export", () => {
    const csv = "Когда;Кто\n22.12.2026;«Анна, 100%»";
    assert.deepEqual(parseDataUri(`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`), { encoding: "utf8", content: csv });
    assert.deepEqual(parseDataUri("data:,"), { encoding: "utf8", content: "" });
  });

  it("base64 stays as it is, its bytes are written by the file system: the Excel file", () => {
    assert.deepEqual(parseDataUri("data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,UEsDBBQ+/w=="), {
      encoding: "base64",
      content: "UEsDBBQ+/w=="
    });
  });

  it("any other address is not a data URI", () => {
    assert.equal(parseDataUri("file:///cache/shbz-exports/hours.xlsx"), null);
    assert.equal(parseDataUri("https://example.com/a,b"), null);
    assert.equal(parseDataUri("data:broken"), null);
  });
});

it("on web the address is a download link as it is", async () => {
  assert.equal(await downloadedFileUriOnWeb({ uri: "data:text/csv,a", fileName: "a.csv" }), "data:text/csv,a");
});
