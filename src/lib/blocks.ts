import type { Lesson, SchoolSetup, Shift } from './types'

// The same rule as `block_limit` in src-tauri/src/lessons.rs: the editor, the checks, the solver and
// import must agree on the longest session a lesson may have.
export const LONGEST_BLOCK = 6
export const ALWAYS_ALLOWED_BLOCK = 3

/** Periods in the longest working day of a shift, or null if it has none. */
export function longestDay(setup: SchoolSetup, sh: Shift): number | null {
  const lens = setup.days.map((d, i) => (d.working ? sh.days[i]?.length ?? 0 : 0)).filter(n => n > 0)
  return lens.length ? Math.max(...lens) : null
}

/** 6, or the periods of the shift's longest working day if smaller, never below 3. Shorter days are skipped. */
export function blockLimitForShift(setup: SchoolSetup, sh: Shift): number {
  return Math.max(ALWAYS_ALLOWED_BLOCK, Math.min(LONGEST_BLOCK, longestDay(setup, sh) ?? LONGEST_BLOCK))
}

/** Working days of the shift with fewer than `len` periods (a block of `len` is not placed there). */
export function daysTooShort(setup: SchoolSetup, sh: Shift, len: number): string[] {
  return setup.days.flatMap((d, i) => {
    const n = sh.days[i]?.length ?? 0
    return d.working && n > 0 && n < len ? [`${d.name} (${n} ${n === 1 ? 'period' : 'periods'})`] : []
  })
}

/** "Monday", "Monday and Friday", "Monday, Tuesday and Friday". */
export const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

export function lessonShift(setup: SchoolSetup, l: Lesson): Shift | undefined {
  const cls = l.parts.map(p => setup.master.classes.find(c => c.id === p.classId)).find(Boolean)
  return cls ? setup.shifts.find(s => s.id === cls.shift) : undefined
}

/** The longest session this lesson may have (without a class yet: the smallest limit of the school's shifts). */
export function blockLimit(setup: SchoolSetup, l: Lesson): number {
  const sh = lessonShift(setup, l)
  if (sh) return blockLimitForShift(setup, sh)
  const all = setup.shifts.filter(s => s.enabled).map(s => blockLimitForShift(setup, s))
  return all.length ? Math.min(...all) : LONGEST_BLOCK
}

/** "single", "double", "triple", "4-period block". */
export const blockName = (n: number) => (n === 1 ? 'single' : n === 2 ? 'double' : n === 3 ? 'triple' : `${n}-period block`)

/** The choices for "Session length". */
export function lengthOptions(max: number): { v: number; l: string }[] {
  return Array.from({ length: max }, (_, i) => i + 1).map(v => ({
    v, l: v === 1 ? 'Single (1 period)' : v === 2 ? 'Double (2 periods)' : v === 3 ? 'Triple (3 periods)' : `${v} periods in a row`,
  }))
}
