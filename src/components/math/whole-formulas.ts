// [MOBILE] A formula that fits a line is never torn. KaTeX lets a line break after any top-level «+» or «=», and the site's
// script (`src/domain/math-line-breaks.ts`) then repeats the sign: on a phone «…минимума функции y =» / «= x³ − 12x + 7» and
// «4x +» / «+ 3» were read as a double sign. The site has the width of a page, a phone breaks almost every line.
//
// A formula whose whole width fits the block goes to the next line in one piece; only one longer than a line breaks inside,
// with the repeated sign as on the site. Plain JS in a string for the same reason as the site's script; it runs right before
// it, in the page of a native WebView and in the web app's document.
//
// `--mc-whole: 0` on the root switches it off: a card on the lesson whiteboard has the site's own lines, because what is drawn
// over it on another device is drawn over the same words.

/** The CSS variable that leaves the site's line breaks alone when it is "0". */
export const MATH_WHOLE_VAR = '--mc-whole';

export const WHOLE_FORMULAS_SCRIPT = String.raw`
function keepFormulasWhole(root) {
  var roots = Array.isArray(root) ? root : [root];
  var formulas = [];
  roots.forEach(function (node) {
    if (!node || node.style.getPropertyValue("${MATH_WHOLE_VAR}").trim() === "0") return;
    Array.prototype.forEach.call(node.querySelectorAll(".katex"), function (formula) {
      if (!formula.closest(".katex-display")) formulas.push({ node: formula, root: node });
    });
  });
  // The repeated signs of the last pass are not part of the formula's width.
  formulas.forEach(function (formula) {
    Array.prototype.forEach.call(formula.node.querySelectorAll("[data-mw-clone]"), function (clone) {
      clone.parentNode && clone.parentNode.removeChild(clone);
    });
  });
  // One read of the layout for all of them, then one wave of writes, like the site's pass.
  formulas.forEach(function (formula) {
    var width = 0;
    Array.prototype.forEach.call(formula.node.querySelectorAll(".katex-html > .base"), function (base) {
      width += base.getBoundingClientRect().width;
    });
    var line = formula.root.getBoundingClientRect().width;
    formula.whole = line > 0 && width <= line;
  });
  formulas.forEach(function (formula) {
    formula.node.style.whiteSpace = formula.whole ? "nowrap" : "";
  });
}
`;

/** Name of the function in the web app's document, beside the site's `__applyMathBreaks`. */
export const WHOLE_FORMULAS_GLOBAL = '__keepFormulasWhole';

export const WHOLE_FORMULAS_INLINE_SCRIPT = `${WHOLE_FORMULAS_SCRIPT}\nwindow.${WHOLE_FORMULAS_GLOBAL} = keepFormulasWhole;`;
