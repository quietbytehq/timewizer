import { expect, test, type Page } from '@playwright/test'
import { go, sampleSchool } from './helpers'

// The sample school: 4 classes (6A, 6B, 7A, 7B) with 9 lessons each = 36 lessons.
const count = (page: Page) => page.getByRole('status').filter({ hasText: /^Showing/ })
const filterBy = (page: Page, what: 'subject' | 'teacher' | 'class' | 'room') => page.getByLabel(`Filter by ${what}`)
const search = (page: Page) => page.getByLabel('Search lessons')
const clearBtn = (page: Page) => page.getByRole('button', { name: 'Clear filters' })
/** The buttons in the lesson list (left column). */
const listed = (page: Page) => page.locator('.lg\\:grid-cols-\\[260px_1fr\\] > section').first().locator('button:not(:has-text("Add lesson"))')

test.describe('filters on the Lessons page', () => {
  test('subject, teacher, class and room filters and the search box combine', async ({ page }) => {
    const errors = await sampleSchool(page, { build: false })
    await go(page, 'Lessons')
    await expect(count(page)).toHaveText('Showing 36 of 36 lessons')
    await expect(clearBtn(page)).toHaveCount(0)

    await filterBy(page, 'class').selectOption({ label: 'Grade 6 A' })
    await expect(count(page)).toHaveText('Showing 9 of 36 lessons')
    await expect(listed(page)).toHaveCount(9)
    await filterBy(page, 'subject').selectOption({ label: 'English' })
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')
    await expect(listed(page)).toHaveCount(1)
    await expect(listed(page).first()).toContainText('English · 6A')
    await clearBtn(page).click()
    await expect(count(page)).toHaveText('Showing 36 of 36 lessons')
    await expect(filterBy(page, 'class')).toHaveValue('')
    await expect(filterBy(page, 'subject')).toHaveValue('')

    await filterBy(page, 'teacher').selectOption({ label: 'Hamza Noor' })
    await expect(count(page)).toHaveText('Showing 8 of 36 lessons') // Computer Studies and Art in 4 classes
    await filterBy(page, 'class').selectOption({ label: 'Grade 7 B' })
    await expect(count(page)).toHaveText('Showing 2 of 36 lessons')
    await clearBtn(page).click()

    // a room: lessons that ask for it, and lessons with no room ticked in a class whose own classroom it is
    await filterBy(page, 'room').selectOption({ label: 'Computer Lab' })
    await expect(count(page)).toHaveText('Showing 4 of 36 lessons')
    await filterBy(page, 'room').selectOption({ label: 'Room 1' })
    await expect(count(page)).toHaveText('Showing 7 of 36 lessons') // 6A's lessons without a special room
    await clearBtn(page).click()

    // the search box: any case, every word must be found (teacher's full name, short names, class)
    await search(page).fill('ayesha')
    await expect(count(page)).toHaveText('Showing 2 of 36 lessons')
    await search(page).fill('MATH 7a')
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')
    await search(page).fill('CLAB')
    await expect(count(page)).toHaveText('Showing 4 of 36 lessons')
    // search and filters together
    await filterBy(page, 'class').selectOption({ label: 'Grade 6 B' })
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')

    // nothing matches: a plain message and a way back
    await search(page).fill('no such lesson')
    await expect(count(page)).toHaveText('Showing 0 of 36 lessons')
    await expect(page.getByText('No lessons match these filters.').first()).toBeVisible()
    await page.getByRole('button', { name: 'Show all lessons' }).first().click()
    await expect(count(page)).toHaveText('Showing 36 of 36 lessons')
    await expect(search(page)).toHaveValue('')
    expect(errors).toEqual([])
  })

  test('the filters stay while lessons are edited, added and deleted', async ({ page }) => {
    const errors = await sampleSchool(page, { build: false })
    await go(page, 'Lessons')
    await filterBy(page, 'class').selectOption({ label: 'Grade 7 A' })
    await search(page).fill('science')
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')

    // edit the shown lesson: the filters and the count stay
    await page.getByLabel('Sessions per week').fill('3')
    await expect(listed(page).first()).toContainText('CFE · 3 × 1')
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')
    await expect(search(page)).toHaveValue('science')
    await expect(filterBy(page, 'class')).toHaveValue(/.+/)

    // change it so it no longer matches: it stays on screen while it is being edited, and says so
    await page.getByRole('combobox').filter({ hasText: 'Choose a subject…' }).selectOption({ label: 'Art' })
    await expect(count(page)).toHaveText('Showing 0 of 36 lessons')
    await expect(listed(page)).toHaveCount(1)
    await expect(listed(page).first()).toContainText('Does not match the filters')
    await expect(search(page)).toHaveValue('science')
    await page.getByRole('combobox').filter({ hasText: 'Choose a subject…' }).selectOption({ label: 'Science' })
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')

    // add a lesson: the new (empty) lesson is open for editing, the filters are untouched
    await page.getByRole('button', { name: 'Add lesson' }).click()
    await expect(count(page)).toHaveText('Showing 1 of 37 lessons')
    await expect(listed(page)).toHaveCount(2)
    await expect(listed(page).filter({ hasText: 'No subject' })).toContainText('Does not match the filters')
    await expect(search(page)).toHaveValue('science')

    // delete it: back to the matching lesson, filters still in place
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Delete lesson' }).click()
    await expect(count(page)).toHaveText('Showing 1 of 36 lessons')
    await expect(listed(page)).toHaveCount(1)
    await expect(search(page)).toHaveValue('science')

    // delete the shown lesson too: nothing matches, the filters stay
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Delete lesson' }).click()
    await expect(count(page)).toHaveText('Showing 0 of 35 lessons')
    await expect(page.getByText('No lessons match these filters.').first()).toBeVisible()
    await expect(search(page)).toHaveValue('science')

    expect(errors).toEqual([])
  })

  test('search finds names written in other alphabets, with or without accents', async ({ page }) => {
    const errors = await sampleSchool(page, { build: false })
    await go(page, 'Subjects')
    await page.getByRole('button', { name: 'Add subject' }).click()
    await page.getByRole('textbox', { name: 'Subject name' }).fill('Φυσική Αγωγή')
    await page.getByRole('textbox', { name: 'Short name' }).fill('ΦΑ')
    await go(page, 'Lessons')
    await page.getByRole('button', { name: 'Add lesson' }).click()
    await page.getByRole('combobox').filter({ hasText: 'Choose a subject…' }).selectOption({ label: 'Φυσική Αγωγή' })
    await search(page).fill('φυσικη')
    await expect(count(page)).toHaveText('Showing 1 of 37 lessons')
    await search(page).fill('ΑΓΩΓΗ')
    await expect(count(page)).toHaveText('Showing 1 of 37 lessons')
    await filterBy(page, 'subject').selectOption({ label: 'Φυσική Αγωγή' })
    await expect(count(page)).toHaveText('Showing 1 of 37 lessons')
    expect(errors).toEqual([])
  })
})
