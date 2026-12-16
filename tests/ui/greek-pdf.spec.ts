import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildTimetable, go, sampleSchool, setDialog } from './helpers'

// Both PDFs (timetables, and the substitutions cover sheet) with Greek and Cyrillic names. The built-in PDF
// fonts have no such letters; Timewizer then embeds Noto Sans. Needs `pdftotext` and `pdffonts` (poppler-utils).
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'timewizer-greek-'))
const text = (pdf: string) => execFileSync('pdftotext', [pdf, '-'], { encoding: 'utf8' })
const fonts = (pdf: string) => execFileSync('pdffonts', [pdf], { encoding: 'utf8' })

async function rename(page: Page, list: string, from: RegExp, field: string, to: string) {
  await go(page, list)
  await page.getByRole('button', { name: from }).click()
  await page.getByRole('textbox', { name: field }).fill(to)
}

test.describe('Greek and Cyrillic names in PDFs', () => {
  test('an English-only school keeps the built-in fonts (nothing embedded)', async ({ page }) => {
    await sampleSchool(page)
    await go(page, 'Print & export')
    const pdf = path.join(tmpDir(), 'english.pdf')
    await setDialog(page, { save: pdf })
    await page.getByRole('button', { name: 'Save PDF…' }).click()
    await expect(page.getByRole('status')).toContainText('Saved a PDF')
    expect(fonts(pdf)).not.toContain('NotoSans')
    expect(text(pdf)).toContain('Bilal Ahmed')
  })

  test('the timetable PDF and the cover sheet show Greek and Cyrillic letters', async ({ page }) => {
    const errors = await sampleSchool(page, { build: false })
    await rename(page, 'Teachers', /^Bilal Ahmed/, 'Teacher name', 'Βασίλης Αλεξίου')
    await rename(page, 'Teachers', /^Danish Ali/, 'Teacher name', 'Дмитрий Петров')
    await rename(page, 'Subjects', /^Mathematics/, 'Subject name', 'Μαθηματικά')
    await rename(page, 'Classes', /^Grade 6 A/, 'Class name', 'Τάξη 6 Α')
    await buildTimetable(page)

    const dir = tmpDir()
    await go(page, 'Print & export')
    const pdf = path.join(dir, 'timetables.pdf')
    await setDialog(page, { save: pdf })
    await page.getByRole('button', { name: 'Save PDF…' }).click()
    await expect(page.getByRole('status')).toContainText('Saved a PDF')
    const t = text(pdf)
    for (const want of ['Βασίλης Αλεξίου', 'Дмитрий Петров', 'Μαθηματικά', 'Τάξη 6 Α', 'Ayesha Khan', 'English']) expect(t, want).toContain(want)
    expect(t).not.toMatch(/\?{3,}/)
    expect(fonts(pdf)).toMatch(/NotoSans\s+CID TrueType\s+Identity-H\s+yes/) // embedded (the file is already our Latin/Greek/Cyrillic subset)
    expect(fonts(pdf)).toContain('Helvetica') // Western text keeps the built-in font

    await go(page, 'Substitutions')
    await page.getByLabel('Teacher').selectOption({ label: 'Βασίλης Αλεξίου' })
    await page.getByLabel('First day').fill('2026-11-02')
    await page.getByLabel('Last day').fill('2026-11-02')
    await page.getByLabel('Note (optional)').fill('Σεμινάριο')
    await page.getByRole('button', { name: 'Add absence' }).click()
    const cover = path.join(dir, 'cover.pdf')
    await setDialog(page, { save: cover })
    await page.getByRole('button', { name: 'Save PDF…' }).click()
    await expect(page.getByRole('status')).toContainText('Saved the cover sheet as a PDF')
    const c = text(cover)
    for (const want of ['Βασίλης Αλεξίου', 'Μαθηματικά', 'Σεμινάριο', 'Cover sheet', 'NOT COVERED YET']) expect(c, want).toContain(want)
    expect(c).not.toMatch(/[œ±¸·¼Ä¹º¬’Ã¯»Â‘µ¾¿Å]{4,}/) // no garbled letters
    expect(fonts(cover)).toContain('NotoSans')
    expect(errors).toEqual([])
  })
})
