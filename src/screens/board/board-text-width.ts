// The width a board text with a formula is laid out at. The site's `.wb-text` is as wide as its longest line
// (`width: max-content`, at most 900 units). A formula's page on a phone is a WebView that needs its width
// before it is drawn, so the app works that line out from the TeX: KaTeX's glyph widths and its spacing between
// atoms (relations and binary operators take the most room), at the 1.21 em KaTeX draws a formula at. A little
// wide is harmless (the text is left-aligned); too narrow breaks an equation mid-way, which the site never does.
// Pure: `tests/board-logic.test.ts` checks it against widths measured from KaTeX.
import { splitBoardText } from '@/domain/whiteboard-text';

import { TEXT_MAX_WIDTH } from './board-logic';

/** `.katex { font-size: 1.21em }`. */
const KATEX_EM = 1.21;
/** Onest Medium (the board text's face): about 0.56 em a character, Cyrillic, digits and spaces mixed. */
const TEXT_CHAR_EM = 0.56;
/** Text inside `\text{…}` (KaTeX_Main, or a fallback face for Cyrillic). */
const MATH_TEXT_CHAR_EM = 0.6;
/** Rounding of glyph metrics, sub-pixel layout, the KaTeX fallback faces. */
const SAFETY = 1.06;

type AtomClass = 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close' | 'punct' | 'inner';

// TeX's spacing between atoms in text style (TeXbook ch. 18): 0 none, 1 thin, 2 medium, 3 thick.
const SPACING: Record<AtomClass, Record<AtomClass, number>> = {
  ord: { ord: 0, op: 1, bin: 2, rel: 3, open: 0, close: 0, punct: 0, inner: 1 },
  op: { ord: 1, op: 1, bin: 0, rel: 3, open: 0, close: 0, punct: 0, inner: 1 },
  bin: { ord: 2, op: 2, bin: 0, rel: 0, open: 2, close: 0, punct: 0, inner: 2 },
  rel: { ord: 3, op: 3, bin: 0, rel: 0, open: 3, close: 0, punct: 0, inner: 3 },
  open: { ord: 0, op: 0, bin: 0, rel: 0, open: 0, close: 0, punct: 0, inner: 0 },
  close: { ord: 0, op: 1, bin: 2, rel: 3, open: 0, close: 0, punct: 0, inner: 1 },
  punct: { ord: 1, op: 1, bin: 0, rel: 1, open: 1, close: 1, punct: 1, inner: 1 },
  inner: { ord: 1, op: 1, bin: 2, rel: 3, open: 1, close: 0, punct: 1, inner: 1 },
};
const SPACE_EM = [0, 0.167, 0.222, 0.278] as const;

type Glyph = { w: number; cls: AtomClass };
const g = (w: number, cls: AtomClass = 'ord'): Glyph => ({ w, cls });

const CHARS: Record<string, Glyph> = {
  '=': g(0.78, 'rel'),
  '<': g(0.78, 'rel'),
  '>': g(0.78, 'rel'),
  ':': g(0.28, 'rel'),
  '+': g(0.78, 'bin'),
  '-': g(0.78, 'bin'),
  '*': g(0.5, 'bin'),
  '(': g(0.39, 'open'),
  '[': g(0.28, 'open'),
  ')': g(0.39, 'close'),
  ']': g(0.28, 'close'),
  '!': g(0.28, 'close'),
  '?': g(0.47, 'close'),
  ',': g(0.28, 'punct'),
  ';': g(0.28, 'punct'),
  '.': g(0.28),
  '|': g(0.28),
  '/': g(0.5),
  "'": g(0.3),
  '−': g(0.78, 'bin'),
  '·': g(0.28, 'bin'),
  '×': g(0.78, 'bin'),
  '±': g(0.78, 'bin'),
  '≤': g(0.78, 'rel'),
  '≥': g(0.78, 'rel'),
  '≠': g(0.78, 'rel'),
  '≈': g(0.78, 'rel'),
  '→': g(1, 'rel'),
  '⇒': g(1, 'rel'),
  '⇔': g(1, 'rel'),
  '∞': g(1),
  '°': g(0.4),
};

const COMMANDS: Record<string, Glyph> = {};
const define = (names: string, glyph: Glyph) => {
  for (const name of names.split(' ')) COMMANDS[name] = glyph;
};
define('Rightarrow Leftarrow Leftrightarrow rightarrow leftarrow leftrightarrow to gets mapsto uparrow downarrow Uparrow Downarrow', g(1, 'rel'));
define('Longrightarrow Longleftarrow Longleftrightarrow longrightarrow longleftarrow longleftrightarrow longmapsto', g(1.64, 'rel'));
// `\implies` is `\;\Longrightarrow\;`.
define('implies impliedby iff', g(2.2, 'rel'));
define('le leq ge geq leqslant geqslant ne neq approx equiv sim simeq cong propto asymp doteq lt gt', g(0.78, 'rel'));
define('in notin ni subset subseteq supset supseteq vdash models perp', g(0.78, 'rel'));
define('parallel', g(0.5, 'rel'));
define('mid', g(0.28, 'rel'));
define('ll gg', g(1, 'rel'));
define('times pm mp div cup cap setminus oplus otimes wedge vee land lor', g(0.78, 'bin'));
define('circ bullet ast star', g(0.5, 'bin'));
define('cdot', g(0.28, 'bin'));
define('sum', g(1.06, 'op'));
define('prod coprod', g(0.94, 'op'));
define('int oint', g(0.56, 'op'));
define('iint', g(1, 'op'));
define('infty nabla triangle Box square', g(1));
define('angle measuredangle partial forall exists emptyset varnothing degree', g(0.72));
define('ldots dots cdots vdots ddots', g(1.17, 'inner'));
define('prime', g(0.3));
define('Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega', g(0.78));
define('{ lbrace langle lfloor lceil', g(0.5, 'open'));
define('} rbrace rangle rfloor rceil', g(0.5, 'close'));
define('| Vert', g(0.5));
define('vert', g(0.28));
define('% # & $ _', g(0.83));
// Spacing commands: width only, no atom.
const SPACES: Record<string, number> = {
  ',': 0.167,
  thinspace: 0.167,
  ':': 0.222,
  '>': 0.222,
  medspace: 0.222,
  ';': 0.278,
  thickspace: 0.278,
  '!': -0.167,
  ' ': 0.333,
  enspace: 0.5,
  quad: 1,
  qquad: 2,
};
/** Upright operator names (`\log`, `\sin`, …): about 0.5 em a letter. */
const FUNCTIONS = new Set(
  'log ln lg exp sin cos tan cot tg ctg sec csc arcsin arccos arctan arctg arcctg sh ch th sinh cosh tanh lim max min sup inf det deg dim ker arg gcd lcm Pr'.split(' '),
);
/** One argument drawn at its own width (accents, fonts, decorations). */
const WRAPPERS = new Set(
  'vec hat bar tilde dot ddot check breve acute grave mathring widehat widetilde overline underline overrightarrow overleftarrow overleftrightarrow underbrace overbrace mathbf mathit mathrm mathsf mathtt mathbb mathcal mathfrak mathscr boldsymbol bm pmb cancel bcancel xcancel'.split(
    ' ',
  ),
);
const TEXTS = new Set('text textrm textbf textit textsf texttt textup textnormal mbox hbox operatorname'.split(' '));
const FRACTIONS = new Set('frac tfrac dfrac cfrac binom tbinom dbinom'.split(' '));
const SIZED = new Set('left right middle big Big bigg Bigg bigl bigr Bigl Bigr biggl biggr Biggl Biggr'.split(' '));
const IGNORED = new Set('displaystyle textstyle scriptstyle scriptscriptstyle limits nolimits nonumber notag not'.split(' '));

/** A parser over one formula. Every width it returns is in em of the formula's font, already scaled. */
class TexWidth {
  private i = 0;

  constructor(
    private readonly s: string,
    private readonly display: boolean,
  ) {}

  /** The whole formula. */
  measure(): number {
    return this.list(1, false);
  }

  /** Atoms up to the closing brace of a group (`inGroup`) or the end, at `scale` (1, script 0.7, 0.5). */
  private list(scale: number, inGroup: boolean): number {
    let width = 0;
    let prev: AtomClass | null = null;
    let script: { kind: string; w: number } | null = null;
    while (this.i < this.s.length) {
      const ch = this.s[this.i]!;
      if (ch === '}') {
        this.i += 1;
        if (inGroup) break;
        continue;
      }
      if (/\s/.test(ch)) {
        this.i += 1;
        continue;
      }
      if (ch === '^' || ch === '_') {
        this.i += 1;
        const w = this.atom(scale >= 1 ? 0.7 : 0.5).w + 0.05 * scale;
        // A subscript and a superscript of one base stack: the wider one counts.
        if (script && script.kind !== ch) {
          width += Math.max(0, w - script.w);
          script = null;
        } else {
          width += w;
          script = { kind: ch, w };
        }
        continue;
      }
      script = null;
      const atom = this.atom(scale);
      width += atom.w;
      // A spacing command is no atom: the atoms around it still meet.
      if (atom.cls === null) continue;
      let cls = atom.cls;
      // A binary operator with nothing on its left is unary (`-b`, `(+x)`, `= -1`).
      if (cls === 'bin' && (prev === null || prev === 'bin' || prev === 'op' || prev === 'rel' || prev === 'open' || prev === 'punct')) cls = 'ord';
      // Script styles have no medium or thick spaces.
      if (prev !== null && scale >= 1) width += SPACE_EM[SPACING[prev][cls] as 0 | 1 | 2 | 3];
      prev = cls;
    }
    return width;
  }

  /** `{…}` or one token. */
  private group(scale: number): number {
    this.skipSpaces();
    if (this.s[this.i] === '{') {
      this.i += 1;
      return this.list(scale, true);
    }
    return this.atom(scale).w;
  }

  /** The raw text of a `{…}` argument (or of one character). */
  private rawGroup(): string {
    this.skipSpaces();
    if (this.s[this.i] !== '{') {
      const ch = this.s[this.i] ?? '';
      this.i += 1;
      return ch;
    }
    let depth = 0;
    const start = this.i + 1;
    while (this.i < this.s.length) {
      const ch = this.s[this.i]!;
      if (ch === '\\') this.i += 1;
      else if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          this.i += 1;
          return this.s.slice(start, this.i - 1);
        }
      }
      this.i += 1;
    }
    return this.s.slice(start);
  }

  private skipSpaces(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i]!)) this.i += 1;
  }

  /** One atom and its class (null: a space, no atom). Always moves on unless at the end. */
  private atom(scale: number): { w: number; cls: AtomClass | null } {
    this.skipSpaces();
    const ch = this.s[this.i];
    if (ch === undefined) return { w: 0, cls: null };
    if (ch === '{') {
      this.i += 1;
      return { w: this.list(scale, true), cls: 'ord' };
    }
    if (ch === '~') {
      this.i += 1;
      return { w: 0.333 * scale, cls: null };
    }
    if (ch === '&') {
      this.i += 1;
      return { w: scale, cls: null };
    }
    if (ch !== '\\') {
      this.i += 1;
      const glyph = CHARS[ch];
      return glyph ? { w: glyph.w * scale, cls: glyph.cls } : { w: charEm(ch) * scale, cls: 'ord' };
    }
    // A command: letters, or one symbol.
    const name = /^\\([a-zA-Z]+|[^a-zA-Z])/.exec(this.s.slice(this.i, this.i + 40))?.[1] ?? '';
    this.i += 1 + name.length;
    if (name === '\\' || name === '' || IGNORED.has(name)) return { w: 0, cls: null };
    const space = SPACES[name];
    if (space !== undefined) return { w: space * scale, cls: null };
    if (FUNCTIONS.has(name)) return { w: (name.length * 0.5 + 0.05) * scale, cls: 'op' };
    if (FRACTIONS.has(name)) {
      const script = scale >= 1 ? 0.7 : 0.5;
      const inner = name.startsWith('d') ? scale : name.startsWith('t') ? script : this.display && scale >= 1 ? 1 : script;
      const top = this.group(inner);
      const bottom = this.group(inner);
      return { w: Math.max(top, bottom) + (0.24 + (name.includes('binom') ? 0.8 : 0)) * scale, cls: 'ord' };
    }
    if (name === 'sqrt') {
      this.skipSpaces();
      let index = 0;
      if (this.s[this.i] === '[') {
        const close = this.s.indexOf(']', this.i);
        index = close > this.i ? (close - this.i - 1) * 0.35 : 0;
        this.i = close > this.i ? close + 1 : this.s.length;
      }
      return { w: this.group(scale) + (0.9 + Math.max(0, index - 0.3)) * scale, cls: 'ord' };
    }
    if (SIZED.has(name)) {
      const blank = this.s[this.i] === '.';
      const delimiter = this.atom(scale);
      const cls: AtomClass = name === 'left' || name.endsWith('l') ? 'open' : name === 'right' || name.endsWith('r') ? 'close' : 'ord';
      return { w: blank ? 0.12 * scale : Math.max(0.42 * scale, delimiter.w), cls };
    }
    if (WRAPPERS.has(name)) return { w: this.group(scale), cls: 'ord' };
    if (name === 'boxed') return { w: this.group(scale) + 0.6 * scale, cls: 'ord' };
    if (name === 'operatorname') return { w: [...this.rawGroup()].length * 0.5 * scale, cls: 'op' };
    if (TEXTS.has(name)) return { w: [...this.rawGroup()].length * MATH_TEXT_CHAR_EM * scale, cls: 'ord' };
    if (name === 'color') {
      this.rawGroup();
      return { w: 0, cls: null };
    }
    if (name === 'textcolor') {
      this.rawGroup();
      return { w: this.group(scale), cls: 'ord' };
    }
    if (name === 'begin') return { w: this.environment(this.rawGroup()) * scale, cls: 'inner' };
    if (name === 'end') {
      this.rawGroup();
      return { w: 0, cls: null };
    }
    const glyph = COMMANDS[name];
    // A big operator of a display formula (`\sum`, `\int`) is drawn at its display size.
    if (glyph) return { w: glyph.w * scale * (glyph.cls === 'op' && this.display && scale >= 1 ? 1.5 : 1), cls: glyph.cls };
    // Greek letters and other symbols.
    return { w: (name.length > 1 ? 0.62 : 0.83) * scale, cls: 'ord' };
  }

  /** `\begin{cases}…\end{cases}`, matrices, `aligned`: the widest row, its cells side by side. */
  private environment(env: string): number {
    if (env === 'array') this.rawGroup();
    const close = `\\end{${env}}`;
    const end = this.s.indexOf(close, this.i);
    const body = this.s.slice(this.i, end < 0 ? this.s.length : end);
    this.i = end < 0 ? this.s.length : end + close.length;
    const rows = body
      .split('\\\\')
      .map((row) => row.split('&').reduce((sum, cell, column) => sum + new TexWidth(cell, false).measure() + (column > 0 ? 1 : 0), 0));
    const widest = Math.max(0, ...rows);
    if (env === 'cases') return widest + 1.1;
    if (/^[pbBvV]matrix$/.test(env)) return widest + 1.3;
    return widest + 0.4;
  }
}

/** A letter or any other character typed inside a formula (italic Latin, digits, Cyrillic in a fallback face). */
function charEm(ch: string): number {
  if (/[0-9]/.test(ch)) return 0.5;
  if (/[ijl]/.test(ch)) return 0.4;
  if (ch === 'm') return 0.88;
  if (ch === 'w') return 0.72;
  if (/[a-z]/.test(ch)) return 0.58;
  if (/[MW]/.test(ch)) return 1.05;
  if (/[A-Z]/.test(ch)) return 0.82;
  return 0.65;
}

/** A formula's width in em of the board text around it. */
export function texWidthEm(latex: string, display: boolean): number {
  return new TexWidth(latex, display).measure() * KATEX_EM;
}

/**
 * The width of a board text with a formula, in world units: its widest written line (text in Onest at about
 * 0.56 em a character, formulas by `texWidthEm`; a `$$…$$` formula on its own line), within the site's 900.
 */
export function boardTextWidth(text: string, size: number): number {
  const lines: number[] = [];
  let line = 0;
  for (const segment of splitBoardText(text)) {
    if (segment.kind === 'text') {
      segment.text.split('\n').forEach((piece, index) => {
        if (index > 0) {
          lines.push(line);
          line = 0;
        }
        line += [...piece].length * TEXT_CHAR_EM;
      });
    } else if (segment.kind === 'inline') {
      line += texWidthEm(segment.latex, false);
    } else {
      lines.push(line);
      lines.push(texWidthEm(segment.latex, true));
      line = 0;
    }
  }
  lines.push(line);
  const widest = Math.max(0, ...lines);
  return Math.min(TEXT_MAX_WIDTH, Math.max(size * 2, Math.ceil(widest * size * SAFETY) + 4));
}
