import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildTimetable, go, openTimetable, pickEntity, pickView, sampleSchool, setDialog } from './helpers'

// The sample school (default bells: 7 periods Monday-Thursday, 5 on Friday, a break after period 3
// that cannot be crossed) with a 10-period lab for Grade 7 A, entered as two lesson rows:
// "Laboratory Work, 2 × 3 periods" and "Laboratory Work, 1 × 4 periods".
const LAB = 'Laboratory Work'
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'timewizer-blocks-'))

async function addLab(page: Page, len: string, sessions: string) {
  await page.getByRole('button', { name: 'Add lesson' }).click()
  await page.getByRole('combobox').filter({ hasText: 'Choose a subject…' }).selectOption({ label: LAB })
  await page.getByLabel('Session length').selectOption({ label: len })
  await page.getByLabel('Sessions per week').fill(sessions)
  await page.getByRole('button', { name: 'Add a class' }).click()
  await page.getByRole('combobox').filter({ hasText: 'Choose a class…' }).selectOption({ label: 'Grade 7 A' })
  await page.getByRole('group', { name: 'Teachers' }).getByLabel('Care Fernandes').check()
  await page.getByRole('group', { name: 'Rooms this lesson can use' }).getByLabel('Science Lab').check()
}

async function deleteLessonOf7A(page: Page, subject: string) {
  await page.getByLabel('Filter by class').selectOption({ label: 'Grade 7 A' })
  await page.getByLabel('Filter by subject').selectOption({ label: subject })
  await expect(page.getByRole('status').filter({ hasText: /^Showing 1 of/ })).toBeVisible()
  page.once('dialog', d => d.accept())
  await page.getByRole('button', { name: 'Delete lesson' }).click()
  await page.getByRole('button', { name: 'Clear filters' }).click()
}

/** Sample school + the lab, ready to build. 7A gives up Science and Social Studies to make room. */
async function labSchool(page: Page) {
  const errors = await sampleSchool(page, { build: false })
  await go(page, 'Subjects')
  await page.getByRole('button', { name: 'Add subject' }).click()
  await page.getByRole('textbox', { name: 'Subject name' }).fill(LAB)
  await page.getByRole('textbox', { name: 'Short name' }).fill('LAB')
  // a 4-period block needs a teacher who may teach 4 periods in a row (the sample says 3)
  await go(page, 'Teachers')
  await page.getByRole('button', { name: /^Care Fernandes/ }).click()
  await page.getByLabel('Most periods in a row').fill('4')
  await go(page, 'Lessons')
  await deleteLessonOf7A(page, 'Science')
  await deleteLessonOf7A(page, 'Social Studies')
  await addLab(page, 'Triple (3 periods)', '2')
  await addLab(page, '4 periods in a row', '1')
  return errors
}

test.describe('longer blocks: a 10-period lab as 3 + 3 + 4', () => {
  test('the editor offers blocks up to 6, and names the days too short for one', async ({ page }) => {
    await sampleSchool(page, { build: false })
    await go(page, 'Lessons')
    const length = page.getByLabel('Session length')
    // Monday-Thursday have 7 periods and Friday 5: a short Friday does not lower the limit
    await expect(length.locator('option')).toHaveText(['Single (1 period)', 'Double (2 periods)', 'Triple (3 periods)', '4 periods in a row', '5 periods in a row', '6 periods in a row'])
    await expect(page.getByText('Up to 6 periods in a row. A long session stays in one room and never crosses a break that cannot be crossed.', { exact: true })).toBeVisible()
    await length.selectOption({ label: '6 periods in a row' })
    await expect(page.getByText('Up to 6 periods in a row. A long session stays in one room and never crosses a break that cannot be crossed. Not placed on Friday (5 periods): too short for 6 periods in a row.')).toBeVisible()
    await length.selectOption({ label: 'Single (1 period)' })

    // a 4-period block with a teacher who may teach only 3 in a row: named
    await length.selectOption({ label: '4 periods in a row' })
    await go(page, 'Check before building')
    await expect(page.getByText(/is a 4-period block \(4 periods in a row\), but Ayesha Khan may teach at most 3 periods in a row/).first()).toBeVisible()

    // without that limit, a 5-period block still cannot fit anywhere (the break splits each day into 3 + 4): the check says why
    await go(page, 'Teachers')
    await page.getByRole('button', { name: /^Ayesha Khan/ }).click()
    await page.getByLabel('Most periods in a row').fill('')
    await go(page, 'Lessons')
    await page.getByLabel('Session length').selectOption({ label: '5 periods in a row' })
    await go(page, 'Check before building')
    await expect(page.getByText(/needs 5 sessions of 5 periods in a row a week, but only 0 will fit/).first()).toBeVisible()
    await expect(page.getByText(/On Monday, Tuesday, Wednesday and Thursday the morning shift has only 4 periods in a row/).first()).toBeVisible()
  })

  test('the lab builds, on three different days, and shows as whole blocks everywhere', async ({ page }) => {
    const errors = await labSchool(page)
    await expect(page.getByRole('status').filter({ hasText: /^Showing/ })).toHaveText('Showing 36 of 36 lessons')

    await go(page, 'Check before building')
    await expect(page.getByText('No impossible lessons found.')).toBeVisible()
    await expect(page.getByText(/104 lesson sessions \(115 periods\)/)).toBeVisible()
    // advice: Friday is too short for the 4-period block
    await expect(page.getByText(/On Friday the morning shift has only 3 periods in a row/).first()).toBeVisible()

    await buildTimetable(page)
    await expect(page.getByText('All 104 lesson sessions are placed.')).toBeVisible()

    // class view: a session shows once, in its first period, and "↑ cont." in each period after it.
    // The lab is 3 + 3 + 4 periods, on three different days.
    await openTimetable(page)
    await pickView(page, 'Class')
    await pickEntity(page, /Grade 7 A/)
    const labs = page.locator(`div[draggable][title^="${LAB} "]`)
    /** For each lab session: [day column, first row, periods shown (the chip plus the "cont." cells under it)]. */
    const blocks = () => labs.evaluateAll(els => els.map(el => {
      const td = el.closest('td')!
      const tr = td.parentElement as HTMLTableRowElement
      let n = 1
      for (let row = tr.nextElementSibling as HTMLTableRowElement | null; row; row = row.nextElementSibling as HTMLTableRowElement | null) {
        const cell = row.cells[td.cellIndex]
        if (!cell || !/↑ cont\./.test(cell.textContent ?? '')) break
        n++
      }
      return [td.cellIndex, tr.rowIndex, n]
    }))
    const shown = async () => {
      await expect(labs).toHaveCount(3)
      const b = await blocks()
      expect(b.map(x => x[2]).sort()).toEqual([3, 3, 4])
      expect(new Set(b.map(x => x[0])).size).toBe(3) // three different days
    }
    await shown()
    // the same in the teacher's and the room's view
    await pickView(page, 'Teacher')
    await pickEntity(page, /Care Fernandes/)
    await shown()
    await pickView(page, 'Room')
    await pickEntity(page, /Science Lab/)
    await shown()

    // print preview, PDF, Excel and both CSVs
    await go(page, 'Print & export')
    await expect(page.getByLabel('Preview of the page')).toBeVisible()
    const dir = tmpDir()
    await setDialog(page, { save: path.join(dir, 'all.pdf') })
    await page.getByRole('button', { name: 'Save PDF…' }).click()
    await expect(page.getByRole('status')).toContainText('Saved a PDF')
    // the 7A page names the lab once per session (one tile per block, not one per period)
    const pages = execFileSync('pdftotext', ['-layout', path.join(dir, 'all.pdf'), '-'], { encoding: 'utf8' }).split('\f')
    const p7a = pages.find(t => /Grade 7 A\s/.test(t) && /Class timetable/.test(t))!
    expect(p7a, 'the 7A page').toBeTruthy()
    expect(p7a.match(new RegExp(LAB, 'g'))?.length).toBe(3)

    await setDialog(page, { save: path.join(dir, 'timetables.csv') })
    await page.getByRole('button', { name: 'Save CSV…', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('Saved')
    const csv = fs.readFileSync(path.join(dir, 'timetables.csv'), 'utf8')
    const block7a = csv.split(/\r?\n\r?\n/).find(b => b.includes('Class: Grade 7 A'))!
    // a block names the lab in its first period and says "continued" in the others: 2 + 2 + 3
    expect(block7a.match(new RegExp(`${LAB} \\(continued\\)`, 'g'))?.length).toBe(7)

    await setDialog(page, { save: path.join(dir, 'list.csv') })
    await page.getByRole('button', { name: 'Save lesson list (CSV)…' }).click()
    await expect(page.getByRole('status')).toContainText('Saved')
    const list = fs.readFileSync(path.join(dir, 'list.csv'), 'utf8').split(/\r?\n/).filter(l => l.includes(LAB))
    expect(list).toHaveLength(3)
    expect(list.map(l => l.split(',')[6]).sort()).toEqual(['3', '3', '4']) // the Periods column

    await setDialog(page, { save: path.join(dir, 'timetables.xlsx') })
    await page.getByRole('button', { name: 'Save Excel…' }).click()
    await expect(page.getByRole('status')).toContainText('Saved')
    expect(fs.readFileSync(path.join(dir, 'timetables.xlsx')).subarray(0, 2).toString()).toBe('PK')
    expect(errors).toEqual([])
  })
})
