import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { go, newSchool, openApp, setDialog, tmpFile } from './helpers'

// Unsaved changes are never lost silently: closing the window, closing the school and opening a
// backup ask "Save / Don't save / Cancel". The window's close button is simulated through
// tauri-shim.js (__twRequestClose); the real button needs a manual check on Linux and Windows.

const prompt = (page: Page) => page.getByRole('alertdialog', { name: 'Unsaved changes' })
const requestClose = (page: Page) => page.evaluate(() => (window as any).__twRequestClose())
const windowClosed = (page: Page) => page.evaluate(() => (window as any).__twWindowClosed as boolean)
const header = (page: Page) => page.getByRole('banner')

async function edit(page: Page, name: string) {
  await go(page, 'School')
  await page.getByLabel('School name').fill(name)
  await expect(header(page)).toContainText('unsaved changes')
}

test.describe('unsaved changes', () => {
  test('a school that was just opened closes the window without asking', async ({ page }) => {
    const errors = await openApp(page)
    await newSchool(page, 'Clean Close School')
    await requestClose(page)
    await expect.poll(() => windowClosed(page)).toBe(true)
    await expect(prompt(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('closing the window with changes: Cancel stays, Escape stays', async ({ page }) => {
    const errors = await openApp(page)
    const file = await newSchool(page, 'Cancel Close School')
    const before = fs.readFileSync(file)
    await edit(page, 'Cancel Close School, changed')

    await requestClose(page)
    await expect(prompt(page)).toBeVisible()
    await expect(prompt(page)).toContainText('Save them before closing Timewizer?')
    await prompt(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(prompt(page)).toHaveCount(0)
    expect(await windowClosed(page)).toBe(false)
    await expect(header(page)).toContainText('unsaved changes')

    await requestClose(page)
    await expect(prompt(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(prompt(page)).toHaveCount(0)
    expect(await windowClosed(page)).toBe(false)
    expect(fs.readFileSync(file).equals(before)).toBe(true)
    expect(errors).toEqual([])
  })

  test("closing the window with changes: Don't save closes without saving", async ({ page }) => {
    const errors = await openApp(page)
    const file = await newSchool(page, 'Discard Close School')
    const before = fs.readFileSync(file)
    await edit(page, 'Discard Close School, changed')
    await requestClose(page)
    await prompt(page).getByRole('button', { name: "Don't save" }).click()
    await expect.poll(() => windowClosed(page)).toBe(true)
    expect(fs.readFileSync(file).equals(before)).toBe(true)
    expect(errors).toEqual([])
  })

  test('closing the window with changes: Save saves, then closes', async ({ page }) => {
    const errors = await openApp(page)
    const file = await newSchool(page, 'Save Close School')
    const before = fs.readFileSync(file)
    await edit(page, 'Save Close School, changed')
    await requestClose(page)
    await prompt(page).getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(() => windowClosed(page)).toBe(true)
    expect(fs.readFileSync(file).equals(before)).toBe(false)
    // the saved file holds the change
    await page.goto('/')
    await setDialog(page, { open: file })
    await page.getByRole('button', { name: 'Open file…' }).click()
    await expect(page.getByLabel('School name')).toHaveValue('Save Close School, changed')
    expect(errors).toEqual([])
  })

  test('a save that fails keeps the window open and the changes on screen', async ({ page }) => {
    await openApp(page)
    const file = await newSchool(page, 'Failed Save School')
    await edit(page, 'Failed Save School, changed')
    fs.rmSync(path.dirname(file), { recursive: true, force: true }) // the file's folder is gone
    await requestClose(page)
    await prompt(page).getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Your changes could not be saved, so nothing was closed.')).toBeVisible()
    await expect(prompt(page)).toHaveCount(0)
    expect(await windowClosed(page)).toBe(false)
    await expect(header(page)).toContainText('unsaved changes')
    await expect(page.getByLabel('School name')).toHaveValue('Failed Save School, changed')
  })

  test('after saving, the window closes without asking', async ({ page }) => {
    const errors = await openApp(page)
    await newSchool(page, 'Saved First School')
    await edit(page, 'Saved First School, changed')
    await page.keyboard.press('Control+s')
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
    await requestClose(page)
    await expect.poll(() => windowClosed(page)).toBe(true)
    await expect(prompt(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('the Close button asks: Cancel stays, Don\'t save closes, Save saves and closes', async ({ page }) => {
    const errors = await openApp(page)
    const file = await newSchool(page, 'Close Button School')
    const before = fs.readFileSync(file)
    await edit(page, 'Close Button School, changed')
    const closeBtn = page.getByRole('button', { name: 'Close', exact: true })

    await closeBtn.click()
    await expect(prompt(page)).toContainText('Save them before closing the school?')
    await prompt(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByLabel('School name')).toHaveValue('Close Button School, changed')

    await closeBtn.click()
    await prompt(page).getByRole('button', { name: "Don't save" }).click()
    await expect(page.getByRole('heading', { name: /Timetables, made simple/ })).toBeVisible()
    expect(fs.readFileSync(file).equals(before)).toBe(true)

    // open it again, change it, and choose Save
    await setDialog(page, { open: file })
    await page.getByRole('button', { name: 'Open file…' }).click()
    await expect(page.getByLabel('School name')).toHaveValue('Close Button School')
    await edit(page, 'Close Button School, saved on close')
    await closeBtn.click()
    await prompt(page).getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Timetables, made simple/ })).toBeVisible()
    await setDialog(page, { open: file })
    await page.getByRole('button', { name: 'Open file…' }).click()
    await expect(page.getByLabel('School name')).toHaveValue('Close Button School, saved on close')
    expect(errors).toEqual([])
  })

  test('opening a backup with unsaved changes asks first', async ({ page }) => {
    const errors = await openApp(page)
    await page.evaluate(() => (window as any).__TAURI_INTERNALS__.invoke('test_reset_preferences'))
    await newSchool(page, 'Restore Ask School')
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timewizer-backups-'))
    await go(page, 'Backups')
    await setDialog(page, { open: [dir] })
    await page.getByRole('button', { name: /Choose folder|Change folder/ }).click()
    await page.getByRole('button', { name: 'Back up now' }).click()
    await expect(page.getByRole('status')).toBeVisible()

    await edit(page, 'Restore Ask School, changed')
    await go(page, 'Backups')
    const open = page.getByRole('button', { name: /Open the backup of Restore-Ask-School from/ })
    await open.click()
    await expect(prompt(page)).toContainText('Save them before opening the backup?')
    await prompt(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(header(page)).toContainText('unsaved changes')

    await open.click()
    await setDialog(page, { save: tmpFile('Restore-Ask-copy') })
    await prompt(page).getByRole('button', { name: "Don't save" }).click()
    await expect(page.getByText('Restore-Ask-copy.twz')).toBeVisible()
    await expect(page.getByLabel('School name')).toHaveValue('Restore Ask School')
    await page.evaluate(() => (window as any).__TAURI_INTERNALS__.invoke('test_reset_preferences'))
    expect(errors).toEqual([])
  })
})
