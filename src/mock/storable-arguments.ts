/**
 * The one input layer of the mock: every text a call brings is cleaned like the site's `readJsonBody` does
 * (`storableText`, 95-sync-shell §2.18) — the null character and halves of a surrogate pair, e.g. an emoji cut in two
 * by a length limit, go; the note itself must still be saved.
 *
 * Plain data only: strings, arrays and plain objects. A picked file (`FileUpload`, recognised by its `uri`) is left
 * alone — its URI and name belong to the device — and so is anything that is not plain data (an `AbortSignal`, a
 * callback). A value without such characters, i.e. practically every call, is passed on as the same object.
 */
import { storableText } from "@/domain/storable";

function isPlainObject(value: object): value is Record<string, unknown> {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function storableArgument<T>(value: T): T {
  return clean(value) as T;
}

function clean(value: unknown): unknown {
  if (typeof value === "string") return storableText(value);
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) {
    let copy: unknown[] | null = null;
    for (let index = 0; index < value.length; index += 1) {
      const item: unknown = value[index];
      const cleaned = clean(item);
      if (cleaned !== item) (copy ??= [...(value as unknown[])])[index] = cleaned;
    }
    return copy ?? value;
  }
  if (!isPlainObject(value) || typeof value.uri === "string") return value;
  let copy: Record<string, unknown> | null = null;
  for (const [key, item] of Object.entries(value)) {
    const cleaned = clean(item);
    if (cleaned !== item) (copy ??= { ...value })[key] = cleaned;
  }
  return copy ?? value;
}
