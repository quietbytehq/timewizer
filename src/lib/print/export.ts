import { jsPDF } from 'jspdf'
import type { SchoolSetup } from '../types'
import { CanvasInk, PdfInk } from './ink'
import { drawPage, pageSize, type PrintOptions } from './draw'
import type { PageSpec } from './pages'
import { addUnicodeFont } from './fonts'

/** Draws a page onto a canvas. `pxPerMm` 4 is a screen preview, 8 is about 200 dpi for PNG files. */
export async function renderToCanvas(canvas: HTMLCanvasElement, setup: SchoolSetup, spec: PageSpec, o: PrintOptions, pxPerMm: number) {
  const [w, h] = pageSize(o)
  const ink = new CanvasInk(canvas, w, h, pxPerMm)
  if (o.logo && setup.logo) await ink.preload(setup.logo)
  drawPage(ink, setup, spec, o)
}

const toBase64 = (buf: ArrayBuffer) => {
  let s = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Every name that can appear on a printed page: the school, subjects, teachers, classes, rooms, groups, shifts, days. */
export function namesIn(setup: SchoolSetup): string[] {
  const m = setup.master
  return [setup.name, ...setup.days.map(d => d.name), ...setup.shifts.map(s => s.name), ...setup.shifts.flatMap(s => s.breaks.map(b => b.name)),
    ...m.subjects.flatMap(x => [x.name, x.shortName]), ...m.teachers.flatMap(x => [x.name, x.shortName]),
    ...m.classes.flatMap(x => [x.name, x.shortName, ...x.divisions.flatMap(d => [d.name, ...d.groups.map(g => g.name)])]),
    ...m.rooms.flatMap(x => [x.name, x.shortName]), ...m.buildings.map(b => b.name)]
}

/** All pages in one PDF file, as base64. Names in Greek, Cyrillic and other letters print in Noto Sans. */
export async function pdfBase64(setup: SchoolSetup, pages: PageSpec[], o: PrintOptions): Promise<string> {
  const [w, h] = pageSize(o)
  const doc = new jsPDF({ orientation: o.landscape ? 'landscape' : 'portrait', unit: 'mm', format: [w, h].sort((a, b) => a - b), compress: true })
  doc.setProperties({ title: `${setup.name} timetables`, creator: 'Timewizer' })
  const unicode = await addUnicodeFont(doc, namesIn(setup))
  pages.forEach((spec, i) => {
    if (i > 0) doc.addPage([w, h].sort((a, b) => a - b), o.landscape ? 'landscape' : 'portrait')
    drawPage(new PdfInk(doc, w, h, unicode), setup, spec, o)
  })
  return toBase64(doc.output('arraybuffer'))
}

/** One page as a PNG picture, as base64. */
export async function pngBase64(setup: SchoolSetup, spec: PageSpec, o: PrintOptions): Promise<string> {
  const canvas = document.createElement('canvas')
  await renderToCanvas(canvas, setup, spec, o, 8)
  return canvas.toDataURL('image/png').split(',')[1]
}
