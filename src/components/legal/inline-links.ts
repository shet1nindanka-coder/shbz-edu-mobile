/** The one markup of the legal texts: a link, «[текст](/legal/privacy)» or «[текст](mailto:…)» (`src/lib/legal/types.ts`). Pure. */
export type InlinePart = string | { label: string; href: string };

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** The text cut at its links, in order; a text without one is one part. Nothing of the words is lost. */
export function inlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const start = match.index;
    if (start > last) parts.push(text.slice(last, start));
    parts.push({ label: match[1] ?? '', href: match[2] ?? '' });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** The text without its markup: what is spoken of it. */
export function plainText(text: string): string {
  return inlineParts(text)
    .map((part) => (typeof part === 'string' ? part : part.label))
    .join('');
}
