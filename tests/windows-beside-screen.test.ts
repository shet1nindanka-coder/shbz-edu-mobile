// «What was opened by hand stays open» (test people, round 6; docs/design/glass-over-paper.md §5, «The window became wider or
// narrower»): a `Screen` whose `scroll` depends on the window builds another tree on the other side of 768 pt, and everything inside it
// is mounted anew — a sheet with a half typed text among them. So a sheet, a dialog, an action sheet and a viewer stand BESIDE such a
// `Screen`, in one fragment with it, also those a component of the page brings along.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
/// <reference path="../node_modules/@types/node/path.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import test from "node:test";

import ts from "typescript";

declare const process: { cwd(): string };

const SRC = join(process.cwd(), "src");
const SCREENS = join(SRC, "screens");
const nameOf = (file: string) => relative(SRC, file).split(sep).join("/");

/** «file › window» → why it may stand inside: it closes when an iPad's half becomes narrow, and nothing made in it is lost with it. */
const ALLOWED: Record<string, string> = {
  "screens/content/ContentNumberScreen.tsx › LatexEditorBlock › Dialog": "a question about the saved text; the typed one is kept by its number (`openingNumberText`)",
  "screens/content/ContentTopicEditScreen.tsx › TopicFormSection › BottomSheet": "what can be done with a file: a menu",
  "screens/content/ContentTopicEditScreen.tsx › TopicFormSection › Dialog": "the question before a file is removed",
  "screens/content/ContentTopicsScreen.tsx › TopicDetailPanel › TopicActionsSheet": "a menu of the panel, and a narrow window has no panel",
  "screens/developer/DeveloperPanelScreen.tsx › ActionsTab › Dialog": "a question before an action",
  "screens/developer/DeveloperPanelScreen.tsx › ActionsTab › PhotoRetentionDialog": "a question before an action",
  "screens/developer/DeveloperPanelScreen.tsx › BroadcastTab › Dialog": "the question before a broadcast, whose text is kept (`useKeptForm`)",
  "screens/developer/DeveloperPanelScreen.tsx › BroadcastTab › RecipientsSheet": "who is picked is in the kept form of the broadcast",
  "screens/developer/DeveloperPanelScreen.tsx › SettingsTab › CallTeachersSheet": "who is picked is in the form of the page",
  "screens/developer/DeveloperPanelScreen.tsx › StatusTab › ServerMonitorSheet": "figures to be read",
  "screens/stats/StatsStudentsScreen.tsx › JourneySheet": "the second panel of a wide window; the page keeps which student is in it",
};

/** A window of its own by the name of its component: `AssignSheet`, `Dialog`, `ActionSheet`, `FileViewerModal`. */
const WINDOW = /(Sheet|Dialog|Modal)$/;

type Element = ts.JsxElement | ts.JsxSelfClosingElement;

const files = (directory: string): string[] =>
  readdirSync(directory).flatMap((name: string) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? files(path) : name.endsWith(".tsx") ? [path] : [];
  });

const parsed = new Map<string, ts.SourceFile>();
function sourceOf(file: string): ts.SourceFile {
  const known = parsed.get(file);
  if (known) return known;
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  parsed.set(file, source);
  return source;
}

function elements(root: ts.Node): Element[] {
  const found: Element[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) found.push(node);
    node.forEachChild(visit);
  };
  visit(root);
  return found;
}

const opening = (element: Element) => (ts.isJsxElement(element) ? element.openingElement : element);
const tagOf = (element: Element) => opening(element).tagName.getText();

/** `scroll` of a `Screen` as it is written; "true" — the default. */
function scrollOf(element: Element): string {
  const attribute = opening(element).attributes.properties.find((entry): entry is ts.JsxAttribute => ts.isJsxAttribute(entry) && entry.name.getText() === "scroll");
  const value = attribute?.initializer;
  return value && ts.isJsxExpression(value) ? (value.expression?.getText() ?? "true") : "true";
}

/** Its tree depends on the window: `scroll` is a condition, or the page has one return that scrolls and one that does not. */
function changes(screens: readonly Element[]): boolean {
  const scrolls = new Set(screens.map(scrollOf));
  return [...scrolls].some((scroll) => scroll !== "true" && scroll !== "false") || scrolls.size > 1;
}

/** The file of a component of the app that `file` imports by `name`; the kit (`@/ui`) has no windows of its own to look for. */
function importedFrom(file: string, name: string): string | null {
  for (const statement of sourceOf(file).statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings) && bindings.elements.some((entry) => entry.name.text === name)) return resolve(file, statement.moduleSpecifier.text, name);
  }
  return null;
}

function resolve(file: string, specifier: string, name: string): string | null {
  const base = specifier.startsWith(".") ? join(dirname(file), specifier) : specifier.startsWith("@/") && specifier !== "@/ui" ? join(SRC, specifier.slice(2)) : null;
  if (base === null) return null;
  if (existsSync(`${base}.tsx`)) return `${base}.tsx`;
  const index = join(base, "index.ts");
  if (!existsSync(index)) return null;
  // A barrel: `export { A, type B } from './a'`.
  const line = [...readFileSync(index, "utf8").matchAll(/export \{([^}]*)\} from '([^']+)'/g)].find(([, names]) => names!.split(",").some((entry) => entry.trim() === name));
  return line ? resolve(index, line[2]!, name) : null;
}

/** The windows a component draws, itself or through the components it is made of. */
function windowsOf(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  const tags = new Set(elements(sourceOf(file)).map(tagOf));
  return [...tags].flatMap((tag) => {
    if (WINDOW.test(tag)) return [tag];
    const from = importedFrom(file, tag);
    return from ? windowsOf(from, seen) : [];
  });
}

test("a sheet, a dialog and a viewer stand beside a Screen whose tree depends on the window, not inside it", () => {
  const inside = files(SCREENS).flatMap((file) => {
    const screens = elements(sourceOf(file)).filter((element) => tagOf(element) === "Screen");
    if (!changes(screens)) return [];
    const tags = new Set(screens.flatMap((screen) => elements(screen).map(tagOf)));
    return [...tags].flatMap((tag) => {
      const from = WINDOW.test(tag) ? null : importedFrom(file, tag);
      const windows = WINDOW.test(tag) ? [tag] : from ? windowsOf(from).map((window) => `${tag} › ${window}`) : [];
      return windows.map((window) => `${nameOf(file)} › ${window}`);
    });
  });

  // Both ways: a place that has been put right leaves the list, or the list would let it in again.
  assert.deepEqual([...new Set(inside)].sort(), Object.keys(ALLOWED).sort());
});
