// Runs INSIDE the page (Playwright `page.evaluate`): looks for layout that has drifted, by geometry and not by eye.
// Returns plain data. Everything it needs is inside the function: it is serialised.
export function probeLayout() {
  const vw = document.documentElement.clientWidth;
  const problems = [];
  const cuts = [];
  const short = (text) => text.replace(/\s+/g, ' ').trim().slice(0, 60);

  const styleOf = new Map();
  const css = (el) => {
    let value = styleOf.get(el);
    if (!value) styleOf.set(el, (value = getComputedStyle(el)));
    return value;
  };
  const hiddenOf = new Map();
  /** Not shown to a person: an inactive tab scene (`inert`), decoration, invisible or transparent. */
  const hidden = (el) => {
    if (!el || el === document.documentElement) return false;
    if (hiddenOf.has(el)) return hiddenOf.get(el);
    const s = css(el);
    const value =
      el.hasAttribute('inert') || el.getAttribute('aria-hidden') === 'true' || s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05 || hidden(el.parentElement);
    hiddenOf.set(el, value);
    return value;
  };
  /**
   * The part of `rect` its clipping boxes let through; `sideways` — it lives in a horizontal scroller; `shownTop` /
   * `shownBottom` — what vertical scrollers leave of it at this moment.
   */
  const clip = (el, rect) => {
    let { left, top, right, bottom } = rect;
    let shownTop = top;
    let shownBottom = bottom;
    let sideways = false;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = css(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const box = p.getBoundingClientRect();
      if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) sideways = true;
      // What a vertical scroller hides is only scrolled away; its sides still count.
      const scrollsDown = s.overflowY === 'auto' || s.overflowY === 'scroll';
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
      shownTop = Math.max(shownTop, box.top);
      shownBottom = Math.min(shownBottom, box.bottom);
      if (!scrollsDown) {
        top = Math.max(top, box.top);
        bottom = Math.min(bottom, box.bottom);
      }
    }
    return { left, top, right, bottom, sideways, shownTop, shownBottom };
  };

  const boxes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    const el = node.parentElement;
    if (!el || !text.trim() || hidden(el) || el.closest('script, style, .katex, svg')) continue;
    const overlay = el.closest('[data-testid="dock"], [role="dialog"], [data-testid$="-sheet"]');

    range.selectNodeContents(node);
    const whole = range.getBoundingClientRect();
    if (whole.width < 1 || whole.height < 1) continue;
    const seen = clip(el, whole);
    if (seen.right - seen.left < 2 && !seen.sideways && /[\p{L}\p{N}]/u.test(text)) problems.push({ kind: 'hidden-text', text: short(text) });

    // Past the edge of the screen (a horizontal scroller may go on).
    if (!seen.sideways && (whole.right > vw + 1 || whole.left < -1) && seen.right > vw + 1) problems.push({ kind: 'off-screen', text: short(text), by: Math.round(whole.right - vw) });

    // A word torn between two lines.
    for (const match of text.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top)));
      if (tops.size > 1) problems.push({ kind: 'torn-word', text: match[0], in: short(text) });
    }

    // Cut with «…»: allowed by the design in places, so it is compared with the accepted list.
    const s = css(el);
    if ((s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) || (s.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 3)) cuts.push(short(text));

    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      const c = clip(el, r);
      if (c.right - c.left > 3 && c.bottom - c.top > 3) boxes.push({ ...c, text: short(text), el, overlay });
    }
  }

  // Text over text. The dock and sheets lie over the page by design: only pairs of one layer are compared.
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.overlay !== b.overlay || a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      // By what is on screen now: a line scrolled away under the fixed «Сохранить» does not lie over it.
      const h = Math.min(a.bottom, b.bottom, a.shownBottom, b.shownBottom) - Math.max(a.top, b.top, a.shownTop, b.shownTop);
      if (w <= 2 || h <= 2) continue;
      const smaller = Math.min((a.right - a.left) * (a.bottom - a.top), (b.right - b.left) * (b.bottom - b.top));
      if ((w * h) / smaller <= 0.22) continue;
      problems.push({ kind: 'text-over-text', text: a.text, over: b.text });
    }
  }

  // Controls that stick out of the screen.
  for (const el of document.querySelectorAll('[role="button"], button, [role="tab"], [role="radio"], input, textarea')) {
    if (hidden(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const c = clip(el, r);
    if (!c.sideways && (r.right > vw + 1 || r.left < -1)) problems.push({ kind: 'control-off-screen', text: short(el.getAttribute('aria-label') ?? el.textContent ?? el.dataset.testid ?? '') });
  }

  // Cards of one column standing edge to edge: a lost `gap`. A card is a wide box with large round corners and its
  // own fill; parts of one card (a calendar and its day) have none between them.
  const cards = [];
  for (const el of document.querySelectorAll('div')) {
    const r = el.getBoundingClientRect();
    if (r.width < Math.min(280, vw * 0.6) || r.height < 40) continue;
    const s = css(el);
    if (parseFloat(s.borderTopLeftRadius) < 12 || parseFloat(s.borderBottomLeftRadius) < 12 || hidden(el)) continue;
    if (s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.boxShadow === 'none') continue;
    if (el.closest('[data-testid="dock"], [role="dialog"], [data-testid$="-sheet"], [data-testid^="board"]')) continue;
    cards.push({ el, r });
  }
  for (const a of cards) {
    for (const b of cards) {
      if (a === b || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const apart = b.r.top - a.r.bottom;
      if (apart > -2 && apart < 5 && Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 200) {
        problems.push({ kind: 'cards-touch', text: short(a.el.textContent ?? '').slice(0, 30), and: short(b.el.textContent ?? '').slice(0, 30), apart: Math.round(apart) });
      }
    }
  }

  // The page itself must never scroll sideways.
  if (document.documentElement.scrollWidth > vw + 1) problems.push({ kind: 'page-scrolls-sideways', text: String(document.documentElement.scrollWidth) });

  // Where every line of text stands: the accepted layout is a list of these, compared from run to run.
  const texts = boxes.map((b) => [b.text, Math.round(b.left), Math.round(b.top), Math.round(b.right - b.left), Math.round(b.bottom - b.top)]);

  const key = (p) => JSON.stringify(p);
  return {
    texts,
    problems: [...new Map(problems.map((p) => [key(p), p])).values()], 
    cuts: [...new Set(cuts)].sort(),
  };
}

/**
 * Scrolls the main scroller to its end — of an open sheet or dialog, else of the page; returns its full height, 0 when
 * there was nothing to scroll.
 */
export function scrollToEnd() {
  let best = null;
  const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].filter((el) => !el.closest('[inert]') && el.getBoundingClientRect().height > 0);
  const front = dialogs.at(-1) ?? document;
  for (const el of front.querySelectorAll('div')) {
    if (el.closest('[inert]')) continue;
    const s = getComputedStyle(el);
    if ((s.overflowY !== 'auto' && s.overflowY !== 'scroll') || el.scrollHeight <= el.clientHeight + 24) continue;
    if (!best || el.clientHeight * el.clientWidth > best.clientHeight * best.clientWidth) best = el;
  }
  if (!best) return 0;
  best.scrollTop = best.scrollHeight;
  return best.scrollHeight;
}

/** Scrolled to the end, nothing readable may stay under the dock. */
export function underDock() {
  const dock = document.querySelector('[data-testid="dock"]');
  if (!dock || dock.closest('[inert]')) return [];
  const box = dock.getBoundingClientRect();
  const top = box.top;
  // An open sheet lies over the dock: nothing of the page can be read or pressed anyway.
  const front = document.elementFromPoint(box.left + box.width / 2, top + box.height / 2);
  if (front && !dock.contains(front)) return [];
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !(node.textContent ?? '').trim() || el.closest('[inert], [aria-hidden="true"], [data-testid="dock"], script, style')) continue;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    // What its own scroller hides (a tablet panel ends above the dock) does not lie under the dock.
    let shownTop = r.top;
    let shownBottom = r.bottom;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue;
      const clip = p.getBoundingClientRect();
      shownTop = Math.max(shownTop, clip.top);
      shownBottom = Math.min(shownBottom, clip.bottom);
    }
    if (r.width > 1 && shownBottom - shownTop > 1 && shownBottom > top + 2 && shownTop < innerHeight) found.push({ kind: 'under-dock', text: (node.textContent ?? '').trim().slice(0, 60) });
  }
  return found;
}
