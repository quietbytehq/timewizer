import type { jsPDF } from 'jspdf'
import sansNormal from './fonts/DejaVuSans.ttf?inline'
import sansBold from './fonts/DejaVuSans-Bold.ttf?inline'
import sansItalic from './fonts/DejaVuSans-Oblique.ttf?inline'
import sansBoldItalic from './fonts/DejaVuSans-BoldOblique.ttf?inline'
import serifNormal from './fonts/DejaVuSerif.ttf?inline'
import serifBold from './fonts/DejaVuSerif-Bold.ttf?inline'
import serifItalic from './fonts/DejaVuSerif-Italic.ttf?inline'
import serifBoldItalic from './fonts/DejaVuSerif-BoldItalic.ttf?inline'

const stripDataUrlPrefix = (dataUrl: string): string => {
  const idx = dataUrl.indexOf(',')
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl
}

const registeredDocs = new WeakSet<jsPDF>()

/** Registers embedded DejaVu Sans & Serif Unicode TrueType fonts on a jsPDF instance. */
export function ensureUnicodeFonts(doc: jsPDF): void {
  if (registeredDocs.has(doc)) return
  registeredDocs.add(doc)

  const fonts: [string, 'DejaVuSans' | 'DejaVuSerif', 'normal' | 'bold' | 'italic' | 'bolditalic', string][] = [
    ['DejaVuSans.ttf', 'DejaVuSans', 'normal', sansNormal],
    ['DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold', sansBold],
    ['DejaVuSans-Oblique.ttf', 'DejaVuSans', 'italic', sansItalic],
    ['DejaVuSans-BoldOblique.ttf', 'DejaVuSans', 'bolditalic', sansBoldItalic],
    ['DejaVuSerif.ttf', 'DejaVuSerif', 'normal', serifNormal],
    ['DejaVuSerif-Bold.ttf', 'DejaVuSerif', 'bold', serifBold],
    ['DejaVuSerif-Italic.ttf', 'DejaVuSerif', 'italic', serifItalic],
    ['DejaVuSerif-BoldItalic.ttf', 'DejaVuSerif', 'bolditalic', serifBoldItalic],
  ]

  for (const [file, family, style, dataUrl] of fonts) {
    doc.addFileToVFS(file, stripDataUrlPrefix(dataUrl))
    doc.addFont(file, family, style)
  }
}
