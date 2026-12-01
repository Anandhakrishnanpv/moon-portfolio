/**
 * A word logo. The symbols are in the fonts now (content/wordGlyphs.ts, scripts/wordfont/build.py): any text in the
 * site's fonts gets them on its own, so this is plain text, kept for the places that ask for a word logo by name.
 */
export function Wordmark({ text }: { text: string; all?: boolean; className?: string }) {
  return <>{text}</>
}
