import { useState } from 'react'
import { addToCatalog } from '../api'
import { CATALOG_STATUSES } from '../catalogStatuses'

// Saves the game to the catalog as soon as a status is picked
function CatalogSelect({ game, status = '', onSaved }) {
  const [saving, setSaving] = useState('')
  const [failed, setFailed] = useState(false)

  async function handleChange(e) {
    const newStatus = e.target.value
    setSaving(newStatus)
    setFailed(false)
    try {
      await addToCatalog(game.igdb_id, newStatus, 0, game.title, game.cover_url)
      onSaved(game.igdb_id, newStatus)
    } catch {
      setFailed(true)
    } finally {
      setSaving('')
    }
  }

  return (
    <div className="shrink-0 text-right">
      <select
        value={saving || status}
        onChange={handleChange}
        disabled={Boolean(saving)}
        aria-label={`Catalog status for ${game.title}`}
        className={`w-27 sm:w-36 px-2 sm:px-2.5 py-2 text-xs sm:text-sm bg-[#1f152e] border rounded-lg cursor-pointer focus:outline-none focus:border-purple-500 disabled:opacity-50 transition-colors ${
          status ? 'border-purple-500/60 text-white' : 'border-purple-900/40 text-[#B68EDA] hover:border-purple-500/60'
        }`}
      >
        <option value="" disabled hidden>+ Catalog</option>
        {CATALOG_STATUSES.map(s => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>
      {failed && <p role="alert" className="mt-1 text-xs text-red-400">Couldn&apos;t save</p>}
    </div>
  )
}

export default CatalogSelect
