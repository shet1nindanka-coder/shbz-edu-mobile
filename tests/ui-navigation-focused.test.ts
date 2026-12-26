// Whether a screen is in front (`useNavigationFocused`) after the React Compiler has had it (people, round 3): the compiler takes a call
// whose name is not a hook's for a plain function and keeps its first answer, so a page that had been left went on being in front.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

const { transformFileSync } = createRequire(import.meta.url)("@babel/core") as {
  transformFileSync: (file: string, options: object) => { code: string };
};

describe("useNavigationFocused", () => {
  it("asks the navigator on every render", () => {
    const { code } = transformFileSync("src/ui/internal/close-on-blur.ts", {
      presets: ["babel-preset-expo"],
      caller: { name: "metro", bundler: "metro", platform: "web", isDev: false, supportsReactCompiler: true },
      babelrc: false,
      configFile: false,
    });
    const hook = code.slice(code.indexOf("function useNavigationFocused"));
    assert.match(code, /compiler-runtime/, "the compiler has run");
    assert.match(hook, /readScreenFocus\(\)/);
    assert.doesNotMatch(hook, /_compilerRuntime/);
  });
});
