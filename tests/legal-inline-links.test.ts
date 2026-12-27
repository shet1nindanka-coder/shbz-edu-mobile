// The one markup of the legal texts, a link (`src/components/legal/inline-links.ts`): over every line of the four documents and of the consent window
// nothing of the words is lost, and every link leads somewhere the app can open.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { inlineParts, plainText } from "@/components/legal/inline-links";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";
import { legalDocuments } from "@/lib/legal";
import { legalTarget } from "@/navigation/targets";
import { createTestMock } from "@/mock/testing";

function stringsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(stringsOf) : [];
}

describe("the links of a legal text", () => {
  it("cut a line at its links, in order", () => {
    assert.deepEqual(inlineParts("Политика [здесь](/legal/privacy), письмо [нам](mailto:a@b.ru)."), [
      "Политика ", { label: "здесь", href: "/legal/privacy" }, ", письмо ", { label: "нам", href: "mailto:a@b.ru" }, ".",
    ]);
    assert.deepEqual(inlineParts("Без ссылок [указать]"), ["Без ссылок [указать]"]);
    assert.equal(plainText("[а](/legal/terms)[б](/legal/consent)"), "аб");
  });

  it("lose nothing in the documents, and each opens a document, a letter, a call or a page", async () => {
    const mock = createTestMock();
    const served = await mock.api.shell.getLegalDocuments();
    const lines = stringsOf([served, ru.consent, en.consent, ru.legal, en.legal]);
    assert.ok(typeof legalDocuments === "function" && lines.length > 200);
    let links = 0;
    for (const line of lines) {
      const parts = inlineParts(line);
      assert.equal(parts.map((part) => (typeof part === "string" ? part : `[${part.label}](${part.href})`)).join(""), line);
      for (const part of parts) {
        if (typeof part === "string") continue;
        links += 1;
        assert.ok(part.label.trim() !== "" && (legalTarget(part.href) !== null || /^(mailto:|tel:|https:\/\/)/.test(part.href)), `${part.label} → ${part.href}`);
      }
    }
    assert.ok(links > 5, `${links} links`);
  });
});
