// Reading a `data:` URI (pure — tests/services-downloaded-file.test.ts).

/** The content of a `data:` URI: base64 as it stands, a text already decoded. */
export type DataUriContent = { encoding: 'base64' | 'utf8'; content: string };

/** `data:text/csv;charset=utf-8,…` / `data:application/…;base64,…` → its content; null for any other URI. */
export function parseDataUri(uri: string): DataUriContent | null {
  if (!/^data:/i.test(uri)) return null;
  const comma = uri.indexOf(',');
  if (comma === -1) return null;
  const content = uri.slice(comma + 1);
  return /;base64$/i.test(uri.slice(0, comma)) ? { encoding: 'base64', content } : { encoding: 'utf8', content: decodeURIComponent(content) };
}
