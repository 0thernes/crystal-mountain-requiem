/** Trims, removes control and bidi-override characters, and caps length. Non-strings become ''. */
export function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  // Cap by whole characters, so an emoji at the limit is never cut in half.
  return Array.from(cleaned).slice(0, maxLength).join('');
}
