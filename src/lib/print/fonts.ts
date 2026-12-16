// PDFs use the built-in PDF fonts (Helvetica, Times) for Western text, as before. Those fonts only hold
// Western letters, so any text with other letters (Greek, Cyrillic, more of Latin) is written in Noto Sans,
// which is kept inside the app (src/assets/fonts, SIL Open Font License 1.1; see THIRD-PARTY-NOTICES.md).
// The font files are loaded only when a PDF is made, so starting the app stays as quick as before.
import type { jsPDF } from 'jspdf'

/** Letters the built-in PDF fonts can show (Windows-1252). */
const WESTERN = /^[\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]*$/
/** Letters the Noto Sans subset holds (see scripts/make-pdf-font.sh). Anything else prints as "?". */
// The range U+0300-036F (accents that combine with a letter) is meant: the font holds them.
// eslint-disable-next-line no-misleading-character-class
const NOT_IN_SUBSET = /[^\u0020-\u007E\u00A0-\u024F\u0300-\u036F\u0370-\u03FF\u0400-\u052F\u1E00-\u1EFF\u1F00-\u1FFF\u2000-\u206F\u20A0-\u20CF\u2100-\u214F\u2190-\u21FF\u2212\uFFFD]/g

export const UNICODE_FONT = 'NotoSans'

/** True if the text needs the Unicode font. */
export const needsUnicode = (s: string) => !WESTERN.test(s)

/** Text for the built-in fonts: anything they cannot show becomes "?". */
export const westernOnly = (s: string) => s.replace(/[^\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '?')

/** Text for the Noto Sans subset: anything it does not hold becomes "?". */
export const subsetOnly = (s: string) => s.replace(NOT_IN_SUBSET, '?')

let loaded: Promise<{ regular: string; bold: string }> | null = null

/** The two font files as base64, loaded once. */
function fontFiles() {
  loaded ??= Promise.all([
    import('@/assets/fonts/NotoSans-Regular-subset.ttf?inline'),
    import('@/assets/fonts/NotoSans-Bold-subset.ttf?inline'),
  ]).then(([r, b]) => ({ regular: r.default.split(',')[1], bold: b.default.split(',')[1] }))
  return loaded
}

/** Adds Noto Sans (regular and bold) to a PDF, if any of `texts` needs it. Returns whether it was added. */
export async function addUnicodeFont(doc: jsPDF, texts: Iterable<string>): Promise<boolean> {
  let need = false
  for (const t of texts) if (needsUnicode(t)) { need = true; break }
  if (!need) return false
  const f = await fontFiles()
  doc.addFileToVFS('NotoSans-Regular.ttf', f.regular)
  doc.addFont('NotoSans-Regular.ttf', UNICODE_FONT, 'normal')
  doc.addFileToVFS('NotoSans-Bold.ttf', f.bold)
  doc.addFont('NotoSans-Bold.ttf', UNICODE_FONT, 'bold')
  return true
}

/**
 * Sets the font for one piece of text and returns the text to write. Western text keeps the built-in
 * font; other text uses Noto Sans when it was added (italic prints upright, serif as sans-serif).
 */
export function fontFor(doc: jsPDF, text: string, family: 'helvetica' | 'times', style: 'normal' | 'bold' | 'italic' | 'bolditalic', unicode: boolean): string {
  if (unicode && needsUnicode(text)) {
    doc.setFont(UNICODE_FONT, style.startsWith('bold') ? 'bold' : 'normal')
    return subsetOnly(text)
  }
  doc.setFont(family, style)
  return westernOnly(text)
}
