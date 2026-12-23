// The call link of a person who is not signed in yet (src/navigation/pending-link.ts; 95-sync-lesson-call §3.8.1,
// 95-sync-shell §2.3): only `/call/<id>` is kept, it is read once, and it wins over the weak-password settings.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";

import { SITE_HOST } from "@/domain/site-host";
import { linkAfterSignIn, rememberPendingLink, takePendingLink } from "@/navigation/pending-link";
import { planNavigation } from "@/navigation/routes";

describe("pending link", () => {
  beforeEach(() => {
    takePendingLink();
  });

  it("keeps a call link in every form the app can be opened with", () => {
    const call = { screen: "lessonCall.main", lessonId: "les_live-1" } as const;
    for (const url of [
      "/call/les_live-1",
      "shbz://call/les_live-1",
      "shbz:///call/les_live-1",
      "shbz://call/les_live-1/",
      "shbz://call/les_live-1?from=chat#top",
      "exp://192.168.0.12:8081/--/call/les_live-1",
      "exp://u.expo.dev/abc/--/call/les_live-1?x=1",
      "http://localhost:8081/call/les_live-1",
      `https://${SITE_HOST}/call/les_live-1`,
    ]) {
      assert.equal(rememberPendingLink(url), true, url);
      assert.deepEqual(takePendingLink(), call, url);
    }
  });

  it("keeps nothing else: no other address may choose what opens after a sign-in", () => {
    for (const url of [
      null,
      undefined,
      "",
      "/",
      "shbz://",
      "shbz:///",
      "https://example.org",
      "/login",
      "/call",
      "/call/",
      "/call/a/b",
      "/call/%D1%8F",
      "/call/../settings",
      `/call/${"x".repeat(65)}`,
      "shbz://settings?passwordWeak=1",
      "shbz://student/homeworks/hw_1",
      "exp://192.168.0.12:8081/--/",
      "https://example.org/x?next=/call/les_1",
      "https://example.org/x#/call/les_1",
      "javascript:alert(1)",
    ]) {
      assert.equal(rememberPendingLink(url), false, String(url));
      assert.equal(takePendingLink(), null, String(url));
    }
  });

  it("is read once, the latest one wins, and an unrelated link does not drop it", () => {
    rememberPendingLink("shbz://call/les_1");
    rememberPendingLink("shbz://call/les_2");
    rememberPendingLink("shbz://settings");
    assert.deepEqual(takePendingLink(), { screen: "lessonCall.main", lessonId: "les_2" });
    assert.equal(takePendingLink(), null);
  });

  it("wins over the weak-password settings; without either nothing opens", () => {
    rememberPendingLink("shbz://call/les_1");
    assert.deepEqual(linkAfterSignIn({ passwordWeak: true }), { screen: "lessonCall.main", lessonId: "les_1" });
    // The link is gone with the first answer: the next sign-in shows the notice.
    assert.deepEqual(linkAfterSignIn({ passwordWeak: true }), { screen: "shell.settings", passwordWeak: true });
    assert.equal(linkAfterSignIn({ passwordWeak: false }), null);
    assert.equal(linkAfterSignIn(), null);
  });

  it("gives a link every role can open, over its own tree", () => {
    for (const role of ["STUDENT", "TEACHER", "DEVELOPER"] as const) {
      rememberPendingLink("/call/les_1");
      const link = linkAfterSignIn();
      assert.ok(link);
      assert.deepEqual(planNavigation(link, role), { kind: "overlay", href: { pathname: "/call/[lessonId]", params: { lessonId: "les_1" } } }, role);
    }
  });

  it("lives in memory only", () => {
    const source = readFileSync("src/navigation/pending-link.ts", "utf8") + readFileSync("src/navigation/use-pending-link.ts", "utf8");
    assert.equal(/AsyncStorage|SecureStore|localStorage|sessionStorage|console\./.test(source), false);
  });
});
