import { useEffect, useRef, useState } from 'react'
import { createPlaylist } from '../api'

const INPUT_CLASS = 'w-full px-3 py-2 text-sm bg-[#0e0a15] border border-purple-900/40 rounded-lg text-white placeholder-zinc-600 focus:outline-none focus:border-purple-500 transition-colors'

function NewPlaylistDialog({ onCreated, onClose }) {
  const dialogRef = useRef(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState('public')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setFailed(false)
    try {
      await createPlaylist(title.trim(), description.trim(), visibility)
      await onCreated()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="new-playlist-title"
      onClose={onClose}
      className="m-auto w-[calc(100%-3rem)] max-w-sm p-6 bg-[#1a1025] border border-purple-900/40 rounded-xl text-white backdrop:bg-black/60"
    >
      <h2 id="new-playlist-title" className="text-lg font-semibold mb-4">New playlist</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="block text-sm text-zinc-400 mb-1.5">Name</span>
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            maxLength={100}
            required
            autoFocus
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="block text-sm text-zinc-400 mb-1.5">Description (optional)</span>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            maxLength={500}
            rows={2}
            className={`${INPUT_CLASS} resize-none`}
          />
        </label>
        <div role="group" aria-label="Visibility" className="flex gap-2">
          {['public', 'private'].map(option => (
            <button
              key={option}
              type="button"
              aria-pressed={visibility === option}
              onClick={() => setVisibility(option)}
              className={`px-4 py-2 rounded-lg border text-sm capitalize transition-colors cursor-pointer ${
                visibility === option
                  ? 'bg-purple-900/30 border-purple-500 text-purple-300'
                  : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        {failed && <p role="alert" className="text-sm text-red-400">The playlist could not be created. Please try again.</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-zinc-300 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="px-4 py-2 text-sm bg-purple-700 rounded-lg hover:bg-purple-800 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-default"
          >
            {saving ? 'Creating...' : 'Create'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default NewPlaylistDialog
