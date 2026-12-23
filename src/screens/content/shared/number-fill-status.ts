// Whether a text of a number is there and whether a typed one can be saved (docs/spec/07-developer-content.md §1.3.2, §1.4b).
export function hasLatex(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Whether "Save" is offered for a draft (single-number card rule): the draft is non-blank and differs from
 * the saved value after trimming.
 */
export function canSaveLatexDraft(draft: string, saved: string | null | undefined): boolean {
  const trimmed = draft.trim();
  return trimmed.length > 0 && trimmed !== (saved ?? '').trim();
}
