import type { Lesson, MasterData } from './types'

/** What the Lessons page is filtered by. An empty string means "any". */
export interface LessonFilter { subject: string; teacher: string; classId: string; room: string; text: string }

export const NO_FILTER: LessonFilter = { subject: '', teacher: '', classId: '', room: '', text: '' }

/** Filters whose subject, teacher, class or room no longer exists are dropped (for example after a delete). */
export function liveFilter(f: LessonFilter, m: MasterData): LessonFilter {
  return {
    subject: m.subjects.some(s => s.id === f.subject) ? f.subject : '',
    teacher: m.teachers.some(t => t.id === f.teacher) ? f.teacher : '',
    classId: m.classes.some(c => c.id === f.classId) ? f.classId : '',
    room: m.rooms.some(r => r.id === f.room) ? f.room : '',
    text: f.text,
  }
}

export const isFiltering = (f: LessonFilter) => !!(f.subject || f.teacher || f.classId || f.room || f.text.trim())

/** Lower-case text without accents (and Greek final ς as σ), so "Ελληνικά" matches "ελληνικα" and "é" matches "e". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ')

/**
 * Makes a test for one filter. Look-ups are built once, so testing every lesson of a big school is quick.
 * `searchText(l)` is the text the search box looks in, already passed through `fold`.
 * A lesson with no rooms ticked uses its classes' own classrooms, so the room filter counts those too.
 */
export function lessonMatcher(f: LessonFilter, m: MasterData, searchText: (l: Lesson) => string): (l: Lesson) => boolean {
  const home = new Map(m.classes.map(c => [c.id, c.homeRoom]))
  const words = fold(f.text).split(/\s+/).filter(Boolean)
  return l => {
    if (f.subject && l.subject !== f.subject) return false
    if (f.teacher && !l.teachers.includes(f.teacher)) return false
    if (f.classId && !l.parts.some(p => p.classId === f.classId)) return false
    if (f.room && !(l.rooms.length ? l.rooms.includes(f.room) : l.parts.some(p => home.get(p.classId) === f.room))) return false
    if (words.length) {
      const hay = searchText(l)
      if (!words.every(w => hay.includes(w))) return false
    }
    return true
  }
}
