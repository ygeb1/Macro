import { useState } from 'react'
import { removeCatalogEntry, updateCatalogEntry } from '../api'
import { CATALOG_STATUSES } from '../catalogStatuses'
import Dialog from './Dialog'
import { useMessages } from './messagesContext'

const MAX_HOURS = 100000
const INPUT_CLASS = 'w-full px-3 py-2 text-sm bg-[#0e0a15] border border-purple-900/40 rounded-lg text-white focus:outline-none focus:border-purple-500 transition-colors'

// Edits the status and hours of a game in the catalog
function CatalogDialog({ entry, onSaved, onRemoved, onClose }) {
  const { confirm } = useMessages()
  const [status, setStatus] = useState(entry.status)
  const [hours, setHours] = useState(entry.play_hours || '')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run(action) {
    setSaving(true)
    setFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    run(async () => {
      const playHours = Number(hours)
      await updateCatalogEntry(entry.igdb_id, status, playHours)
      onSaved({ ...entry, status, play_hours: playHours })
    })
  }

  async function handleRemove() {
    if (!(await confirm({
      title: 'Remove from your catalog?',
      text: `${entry.title || 'This game'} and its hours will be removed.`,
      button: 'Remove',
    }))) return
    run(async () => {
      await removeCatalogEntry(entry.igdb_id)
      onRemoved(entry)
    })
  }

  return (
    <Dialog title={entry.title || 'Catalog'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="block text-sm text-zinc-400 mb-1.5">Status</span>
          <select value={status} onChange={e => setStatus(e.target.value)} className={INPUT_CLASS}>
            {CATALOG_STATUSES.map(s => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-sm text-zinc-400 mb-1.5">Hours played</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_HOURS}
            step={1}
            value={hours}
            onChange={e => setHours(e.target.value)}
            placeholder="0"
            className={INPUT_CLASS}
          />
        </label>
        {failed && <p role="alert" className="text-sm text-red-400">That didn&apos;t save. Please try again.</p>}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={handleRemove}
            disabled={saving}
            className="mr-auto px-3 py-2 text-sm text-red-400 rounded-lg hover:bg-red-900/20 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-zinc-300 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm bg-purple-700 rounded-lg hover:bg-purple-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export default CatalogDialog
