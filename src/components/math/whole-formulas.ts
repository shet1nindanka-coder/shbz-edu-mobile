// [MOBILE] A formula that fits a line is never torn. KaTeX lets a line break after any top-level «+» or «=», and the site's
// script (`src/domain/math-line-breaks.ts`) then repeats the sign: on a phone «…минимума функции y =» / «= x³ − 12x + 7» and
// «4x +» / «+ 3» were read as a double sign. The site has the width of a page, a phone breaks almost every line.
//
// A formula whose whole width fits the block goes to the next line in one piece; only one longer than a line breaks inside,
// with the repeated sign as on the site — between its terms: what stands in brackets stays together («(a +» / «+ 4)²» was read as
// two brackets), as long as the bracket itself fits a line. Plain JS in a string for the same reason as the site's script; it runs right before
// it, in the page of a native WebView and in the web app's document.
//
// `--mc-whole: 0` on the root switches it off: a card on the lesson whiteboard has the site's own lines, because what is drawn
// over it on another device is drawn over the same words.

/** The CSS variable that leaves the site's line breaks alone when it is "0". */
export const MATH_WHOLE_VAR = '--mc-whole';

/** A wrapper around the pieces of one bracket; the site's pass looks inside it (`math-line-breaks.ts`, [MOBILE]). */
export const WHOLE_FORMULAS_SCRIPT = String.raw`
function keepFormulasWhole(root) {
  var roots = Array.isArray(root) ? root : [root];
  var formulas = [];

  function all(node, selector) {
    return Array.prototype.slice.call(node.querySelectorAll(selector));
  }

  // How many brackets a piece leaves open: of its own children only, «(» inside a fraction or a root cannot break anyway.
  function openedBy(base) {
    return Array.prototype.reduce.call(base.children, function (depth, child) {
      if (child.classList.contains("mopen")) return depth + 1;
      return child.classList.contains("mclose") ? depth - 1 : depth;
    }, 0);
  }

  // Runs of pieces with an open bracket at every joint. A run wider than the line comes apart at its outer bracket, and the
  // brackets inside it are tried by themselves.
  function runsOf(pieces, level, room, sign) {
    var runs = [];
    var run = [];
    pieces.forEach(function (piece, index) {
      run.push(piece);
      if (index < pieces.length - 1 && piece.depth >= level) return;
      if (run.length > 1) {
        var width = run.reduce(function (sum, entry) { return sum + entry.width; }, run[0].first ? 0 : sign);
        if (width <= room) runs.push(run);
        else runs = runs.concat(runsOf(run, level + 1, room, sign));
      }
      run = [];
    });
    return runs;
  }

  roots.forEach(function (node) {
    if (!node || node.style.getPropertyValue("${MATH_WHOLE_VAR}").trim() === "0") return;
    all(node, ".katex").forEach(function (formula) {
      formulas.push({ node: formula, root: node, display: Boolean(formula.closest(".katex-display")) });
    });
  });
  // The repeated signs and the held brackets of the last pass: neither is part of the formula.
  formulas.forEach(function (formula) {
    all(formula.node, "[data-mw-clone]").forEach(function (clone) {
      clone.parentNode && clone.parentNode.removeChild(clone);
    });
    all(formula.node, "[data-mw-group]").forEach(function (group) {
      while (group.firstChild) group.parentNode.insertBefore(group.firstChild, group);
      group.parentNode.removeChild(group);
    });
  });
  // One read of the layout for all of them, then one wave of writes, like the site's pass.
  formulas.forEach(function (formula) {
    var width = 0;
    var depth = 0;
    var pieces = all(formula.node, ".katex-html > .base").map(function (base, index) {
      var own = base.getBoundingClientRect().width;
      width += own;
      depth = Math.max(0, depth + openedBy(base));
      return { base: base, width: own, depth: depth, first: index === 0 };
    });
    var line = formula.root.getBoundingClientRect().width;
    formula.whole = line > 0 && width <= line;
    // The sign repeated at the beginning of a line takes room too: «=» with its space is 1.06 of the font size.
    formula.runs = line > 0 && !formula.whole && pieces.some(function (piece) { return piece.depth > 0; })
      ? runsOf(pieces, 1, line, 1.06 * parseFloat(window.getComputedStyle(formula.node).fontSize || "0"))
      : [];
  });
  formulas.forEach(function (formula) {
    // A formula of its own line needs no such mark: it breaks only when it is longer than the line.
    if (!formula.display) formula.node.style.whiteSpace = formula.whole ? "nowrap" : "";
    formula.runs.forEach(function (run) {
      var group = document.createElement("span");
      group.setAttribute("data-mw-group", "");
      group.style.whiteSpace = "nowrap";
      run[0].base.parentNode.insertBefore(group, run[0].base);
      run.forEach(function (piece) { group.appendChild(piece.base); });
    });
  });
}
`;

/** Name of the function in the web app's document, beside the site's `__applyMathBreaks`. */
export const WHOLE_FORMULAS_GLOBAL = '__keepFormulasWhole';

export const WHOLE_FORMULAS_INLINE_SCRIPT = `${WHOLE_FORMULAS_SCRIPT}\nwindow.${WHOLE_FORMULAS_GLOBAL} = keepFormulasWhole;`;
