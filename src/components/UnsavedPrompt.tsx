import { useEffect } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui'

export type UnsavedChoice = 'save' | 'discard' | 'cancel'

/** Asks what to do with unsaved changes: Save, Don't save, or Cancel (stay). Escape means Cancel. */
export function UnsavedPrompt({ message, onAnswer }: { message: string; onAnswer: (c: UnsavedChoice) => void }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onAnswer('cancel') } }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [onAnswer])
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" style={{ background: 'rgba(15,34,41,0.55)' }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="unsaved-title" aria-describedby="unsaved-text"
        className="w-full max-w-md rounded-2xl border p-6 shadow-xl" style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}>
        <div className="flex items-start gap-3">
          <AlertTriangle size={22} className="mt-0.5 shrink-0" style={{ color: 'var(--highlight)' }} />
          <div>
            <h3 id="unsaved-title" className="text-lg font-semibold">Unsaved changes</h3>
            <p id="unsaved-text" className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>{message}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button kind="ghost" onClick={() => onAnswer('cancel')}>Cancel</Button>
          <Button kind="secondary" onClick={() => onAnswer('discard')}>Don't save</Button>
          <Button kind="primary" autoFocus onClick={() => onAnswer('save')}>Save</Button>
        </div>
      </div>
    </div>
  )
}
