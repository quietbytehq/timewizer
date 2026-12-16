import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Copy, Link2, Plus, Search, Trash2, X } from 'lucide-react'
import type { Lesson, LoadSummary, Load, SchoolSetup } from '@/lib/types'
import { api } from '@/lib/api'
import { Button, Card, Field, inputCls, inputStyle } from './ui'
import { ListDetail } from './MasterData'
import { CopyLessonsDialog } from './CopyLessons'
import { andList, blockLimit, daysTooShort, lengthOptions, lessonShift, longestDay } from '@/lib/blocks'
import { fold, isFiltering, lessonMatcher, liveFilter, NO_FILTER, type LessonFilter } from '@/lib/lessonFilter'

type Props = { setup: SchoolSetup; onChange: (s: SchoolSetup) => void }
const uid = () => crypto.randomUUID()

export function LessonsEditor({ setup, onChange }: Props) {
  const m = setup.master
  const lessons = setup.lessons
  const [copying, setCopying] = useState(false)
  const [rawFilter, setFilter] = useState<LessonFilter>(NO_FILTER)
  const setAll = (l: Lesson[]) => onChange({ ...setup, lessons: l })
  const set = (id: string, patch: Partial<Lesson>) => setAll(lessons.map(x => (x.id === id ? { ...x, ...patch } : x)))

  // Look-ups by id, built once per change of the school's lists (a big school has about 1,800 lessons).
  const look = useMemo(() => ({
    subject: new Map(m.subjects.map(s => [s.id, s])),
    teacher: new Map(m.teachers.map(t => [t.id, t])),
    cls: new Map(m.classes.map(c => [c.id, c])),
    group: new Map(m.classes.flatMap(c => c.divisions.flatMap(d => d.groups.map(g => [g.id, g] as const)))),
    room: new Map(m.rooms.map(r => [r.id, r])),
  }), [m.subjects, m.teachers, m.classes, m.rooms])
  const subject = (id: string) => look.subject.get(id)
  const className = (id: string) => look.cls.get(id)?.shortName || 'Class?'

  const title = (l: Lesson) => {
    const who = l.parts.map(p => {
      const g = p.groupId ? look.group.get(p.groupId) : undefined
      return g ? `${className(p.classId)} ${g.name}` : className(p.classId)
    }).join(', ')
    return `${subject(l.subject)?.name ?? 'No subject'}${who ? ` · ${who}` : ''}`
  }
  const linked = useMemo(() => new Set(setup.links.flatMap(k => k.lessons)), [setup.links])
  const sub = (l: Lesson) => {
    const t = l.teachers.map(id => look.teacher.get(id)?.shortName ?? '?').join(', ')
    return `${t || 'No teacher'} · ${l.cardsPerWeek} × ${l.periodsPerCard}${linked.has(l.id) ? ' · linked' : ''}`
  }

  // Filters stay as they are while lessons are edited, added or deleted. One whose subject, teacher,
  // class or room was deleted is simply dropped. Typing in the search box never waits for the list.
  const filter = liveFilter(rawFilter, m)
  const text = useDeferredValue(filter.text)
  const searchText = (l: Lesson) => fold([
    title(l), sub(l),
    ...l.teachers.map(id => look.teacher.get(id)?.name ?? ''),
    ...l.parts.map(p => look.cls.get(p.classId)?.name ?? ''),
    ...l.rooms.map(id => { const r = look.room.get(id); return r ? `${r.name} ${r.shortName}` : '' }),
    subject(l.subject)?.shortName ?? '',
  ].join(' '))
  // The search text of every lesson is worked out once per change, and only while something is typed.
  const hay = useMemo(() => (text.trim() ? new Map(lessons.map(l => [l.id, searchText(l)])) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [!!text.trim(), lessons, look, linked])
  const filtering = isFiltering(filter)
  const matches = lessonMatcher({ ...filter, text }, m, l => hay?.get(l.id) ?? searchText(l))
  const shownCount = filtering ? lessons.filter(matches).length : lessons.length
  const patchFilter = (p: Partial<LessonFilter>) => setFilter({ ...filter, ...p })
  const clear = () => setFilter(NO_FILTER)
  const pick = (label: string, value: string, key: keyof LessonFilter, options: { id: string; name: string }[]) => (
    <select className={`${inputCls} !w-auto min-w-36 flex-1`} style={inputStyle} aria-label={`Filter by ${label}`}
      value={value} onChange={e => patchFilter({ [key]: e.target.value })}>
      <option value="">Any {label}</option>
      {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  )
  const byName = <X extends { name: string }>(a: X, b: X) => a.name.localeCompare(b.name, undefined, { numeric: true })
  const filterBar = lessons.length > 0 && (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-[2]">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
          <input className={`${inputCls} !pl-9`} style={inputStyle} type="search" aria-label="Search lessons"
            placeholder="Search lessons…" title="Search subject, teacher, class or room names" value={filter.text} onChange={e => patchFilter({ text: e.target.value })} />
        </label>
        {pick('subject', filter.subject, 'subject', m.subjects.map(s => ({ id: s.id, name: s.name || 'Unnamed subject' })).sort(byName))}
        {pick('teacher', filter.teacher, 'teacher', m.teachers.map(t => ({ id: t.id, name: t.name || t.shortName || 'Unnamed teacher' })).sort(byName))}
        {pick('class', filter.classId, 'classId', m.classes.map(c => ({ id: c.id, name: c.name || c.shortName || 'Unnamed class' })).sort(byName))}
        {pick('room', filter.room, 'room', m.rooms.map(r => ({ id: r.id, name: r.name || r.shortName || 'Unnamed room' })).sort(byName))}
      </div>
      <div className="flex items-center gap-3 text-sm" style={{ color: 'var(--muted)' }}>
        <span role="status">Showing {shownCount.toLocaleString('en')} of {lessons.length.toLocaleString('en')} lessons</span>
        {filtering && <Button kind="ghost" className="!px-2 !py-1" onClick={clear}><X size={14} /> Clear filters</Button>}
      </div>
    </div>
  )
  const noMatch = (
    <span>No lessons match these filters. <button type="button" className="font-semibold underline" style={{ color: 'var(--accent)' }} onClick={clear}>Show all lessons</button></span>
  )

  const links = setup.links
  const setLinks = (next: typeof links) => onChange({ ...setup, links: next.filter(k => k.lessons.length >= 2) })
  /** Take a lesson out of its group (the group disappears when fewer than two remain). */
  const unlink = (id: string) => setLinks(links.map(k => ({ ...k, lessons: k.lessons.filter(v => v !== id) })))

  return (
    <>
    {copying && <CopyLessonsDialog setup={setup} onApply={s => onChange(s)} onClose={() => setCopying(false)} />}
    <ListDetail eyebrow="Step 8" title="Lessons"
      action={m.classes.length > 1 && lessons.length > 0 ? (
        <Button kind="secondary" onClick={() => setCopying(true)}><Copy size={15} /> Copy lessons to other classes…</Button>
      ) : undefined} noun="lesson" items={lessons}
      intro="A lesson says who teaches which subject to which class, and how often. Each session a week becomes a lesson session on the timetable."
      empty={m.subjects.length && m.teachers.length && m.classes.length ? 'No lessons yet. Add the first one.'
        : 'First add subjects, teachers and classes, then come back to add lessons.'}
      label={title} sub={sub} shown={filtering ? matches : undefined} filterBar={filterBar} noMatch={noMatch}
      filterKey={[filter.subject, filter.teacher, filter.classId, filter.room, text].join('|')}
      onAdd={() => {
        const id = uid()
        setAll([...lessons, { id, subject: '', teachers: [], parts: [], periodsPerCard: 1, cardsPerWeek: 1, rooms: [] }])
        return id
      }}
      onDelete={id => onChange({
        ...setup,
        lessons: lessons.filter(x => x.id !== id),
        links: links.map(k => ({ ...k, lessons: k.lessons.filter(v => v !== id) })).filter(k => k.lessons.length >= 2),
      })}>
      {x => {
        const setPart = (i: number, patch: Partial<Lesson['parts'][number]>) =>
          set(x.id, { parts: x.parts.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
        const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter(v => v !== id))
        const group = links.find(k => k.lessons.includes(x.id))
        const partners = group ? group.lessons.filter(id => id !== x.id) : []
        const linkable = lessons.filter(l => l.id !== x.id && !links.some(k => k.lessons.includes(l.id))
          && l.cardsPerWeek === x.cardsPerWeek && l.periodsPerCard === x.periodsPerCard)
        const longest = blockLimit(setup, x)
        const lengths = lengthOptions(longest)
        const sh = lessonShift(setup, x)
        const longestDayLen = sh ? longestDay(setup, sh) : null
        const short = sh && x.periodsPerCard > 1 && x.periodsPerCard <= longest ? daysTooShort(setup, sh, x.periodsPerCard) : []
        const lengthHint = (longest < 6 && sh && longestDayLen !== null
          ? `Up to ${longest} periods in a row: the longest school day of the ${sh.name.toLowerCase()} shift has ${longestDayLen} periods.`
          : 'Up to 6 periods in a row. A long session stays in one room and never crosses a break that cannot be crossed.')
          + (short.length ? ` Not placed on ${andList(short)}: too short for ${x.periodsPerCard} periods in a row.` : '')
        const addPartner = (id: string) => {
          if (!id) return
          setLinks(group
            ? links.map(k => (k === group ? { ...k, lessons: [...k.lessons, id] } : k))
            : [...links, { id: uid(), lessons: [x.id, id] }])
        }
        return (
          <>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="Subject">
                <select className={inputCls} style={inputStyle} value={x.subject} onChange={e => set(x.id, { subject: e.target.value })}>
                  <option value="">Choose a subject…</option>
                  {m.subjects.map(s => <option key={s.id} value={s.id}>{s.name || 'Unnamed subject'}</option>)}
                </select>
              </Field>
              <Field label="Session length" hint={lengthHint}>
                <select className={inputCls} style={inputStyle} value={x.periodsPerCard} onChange={e => set(x.id, { periodsPerCard: Number(e.target.value) })}>
                  {lengths.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                  {x.periodsPerCard > longest && <option value={x.periodsPerCard}>{x.periodsPerCard} periods in a row (too long)</option>}
                </select>
                {x.periodsPerCard > longest && (
                  <span role="alert" className="mt-1 block text-xs font-semibold" style={{ color: 'var(--danger)' }}>
                    Too long: a session can be at most {longest} periods here. Choose a shorter one, or split it into two lessons.
                  </span>
                )}
              </Field>
              <Field label="Sessions per week">
                <input className={inputCls} style={inputStyle} type="number" min={1} max={20} value={x.cardsPerWeek}
                  onChange={e => set(x.id, { cardsPerWeek: Math.max(0, Math.floor(Number(e.target.value)) || 0) })} />
              </Field>
            </div>

            <div>
              <div className="eyebrow mb-2">Classes that attend</div>
              <div className="space-y-2">
                {x.parts.map((p, i) => {
                  const c = m.classes.find(k => k.id === p.classId)
                  const groups = c?.divisions.flatMap(d => d.groups.map(g => ({ ...g, label: `${d.name || 'Split'}: ${g.name}` }))) ?? []
                  return (
                    <div key={i} className="flex flex-wrap items-center gap-2">
                      <select className={`${inputCls} !w-48`} style={inputStyle} value={p.classId}
                        onChange={e => setPart(i, { classId: e.target.value, groupId: null })}>
                        <option value="">Choose a class…</option>
                        {m.classes.map(k => <option key={k.id} value={k.id}>{k.name || 'Unnamed class'}</option>)}
                      </select>
                      <select className={`${inputCls} !w-56`} style={inputStyle} value={p.groupId ?? ''} disabled={!groups.length}
                        onChange={e => setPart(i, { groupId: e.target.value || null })}>
                        <option value="">Whole class</option>
                        {groups.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                      </select>
                      <Button kind="ghost" aria-label="Remove class" onClick={() => set(x.id, { parts: x.parts.filter((_, k) => k !== i) })}>
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  )
                })}
                <Button kind="ghost" onClick={() => set(x.id, { parts: [...x.parts, { classId: '', groupId: null }] })}>
                  <Plus size={14} /> Add a class
                </Button>
              </div>
            </div>

            <Field group label="Teachers" hint="Choose more than one if the lesson is team-taught.">
              <div className="flex max-h-44 flex-wrap gap-x-5 gap-y-2 overflow-auto">
                {m.teachers.map(t => (
                  <label key={t.id} className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={x.teachers.includes(t.id)}
                      onChange={e => set(x.id, { teachers: toggle(x.teachers, t.id, e.target.checked) })} />
                    {t.name || 'Unnamed teacher'}
                  </label>
                ))}
                {m.teachers.length === 0 && <span className="text-sm" style={{ color: 'var(--muted)' }}>No teachers yet.</span>}
              </div>
            </Field>

            <Field group label="Must happen at the same time as"
              hint="For lessons that run in parallel, like two halves of a class swapping ICT and Library, or electives across sections. Each session of this lesson will be placed at the same time as the matching session of the others. Only lessons with the same number and length of sessions can be linked.">
              <div className="space-y-2">
                {partners.map(id => {
                  const l = lessons.find(k => k.id === id)
                  return (
                    <div key={id} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}>
                      <Link2 size={14} style={{ color: 'var(--accent)' }} />
                      <span className="flex-1 font-medium">{l ? title(l) : 'A lesson that no longer exists'}<span style={{ color: 'var(--muted)' }}> · {l ? sub(l) : ''}</span></span>
                      <button type="button" aria-label="Remove link" title="Remove from this group" onClick={() => unlink(id)}><X size={15} /></button>
                    </div>
                  )
                })}
                <select className={`${inputCls} !w-full sm:!w-96`} style={inputStyle} value="" aria-label="Add a lesson that happens at the same time"
                  onChange={e => addPartner(e.target.value)} disabled={linkable.length === 0}>
                  <option value="">{linkable.length ? 'Add a lesson to happen at the same time…' : 'No other lessons can be linked to this one'}</option>
                  {linkable.map(l => <option key={l.id} value={l.id}>{title(l)} · {sub(l)}</option>)}
                </select>
                {group && <Button kind="ghost" onClick={() => unlink(x.id)}>Take this lesson out of the group</Button>}
              </div>
            </Field>

            <Field group label="Rooms this lesson can use" hint="Leave all unticked to use the class's own classroom.">
              <div className="flex max-h-44 flex-wrap gap-x-5 gap-y-2 overflow-auto">
                {m.rooms.map(r => (
                  <label key={r.id} className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={x.rooms.includes(r.id)}
                      onChange={e => set(x.id, { rooms: toggle(x.rooms, r.id, e.target.checked) })} />
                    {r.name || 'Unnamed room'}
                  </label>
                ))}
                {m.rooms.length === 0 && <span className="text-sm" style={{ color: 'var(--muted)' }}>No rooms yet.</span>}
              </div>
            </Field>
          </>
        )
      }}
    </ListDetail>
    </>
  )
}

function LoadList({ title, rows }: { title: string; rows: Load[] }) {
  return (
    <Card>
      <div className="eyebrow">{title}</div>
      <div className="mt-3 space-y-3">
        {rows.length === 0 && <p className="text-sm" style={{ color: 'var(--muted)' }}>Nothing to show yet.</p>}
        {rows.map(r => {
          const over = r.used > r.available
          const pct = r.available ? Math.min(100, (r.used / r.available) * 100) : r.used ? 100 : 0
          return (
            <div key={r.id}>
              <div className="flex justify-between text-sm">
                <span className="font-semibold">{r.name || 'Unnamed'}</span>
                <span style={{ color: over ? 'var(--danger)' : 'var(--muted)' }}>
                  {r.used} of {r.available} periods{over ? ' — too many' : ''}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: 'var(--bg)' }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: over ? 'var(--danger)' : pct > 90 ? 'var(--warning)' : 'var(--accent)' }} />
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

export function WorkloadView({ setup }: { setup: SchoolSetup }) {
  const [sum, setSum] = useState<LoadSummary | null>(null)
  useEffect(() => {
    let live = true
    api.lessonLoads(setup).then(r => { if (live) setSum(r) }).catch(() => {})
    return () => { live = false }
  }, [setup])
  return (
    <div className="space-y-6">
      <div>
        <div className="eyebrow">Step 9</div>
        <h2 className="mt-1 text-2xl font-semibold">Workload</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
          Periods taught compared with the periods available each week. {sum ? `${sum.cards} lesson sessions will be placed on the timetable.` : ''}
        </p>
      </div>
      {sum && (
        <div className="grid gap-6 lg:grid-cols-2">
          <LoadList title="Classes" rows={sum.classes} />
          <LoadList title="Teachers" rows={sum.teachers} />
        </div>
      )}
    </div>
  )
}
