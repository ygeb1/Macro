import { useState } from 'react'
import { useMessages } from './messagesContext'

const ACTION_CLASS = 'text-xs text-zinc-600 transition-colors cursor-pointer'

// The text of a reply or comment, which its author can edit or delete
function PostText({ body, noun, canEdit, onSave, onDelete, className = '' }) {
  const { confirm, showError } = useMessages()
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)

  async function handleSave(e) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    setSaving(true)
    try {
      await onSave(text)
      setDraft(null)
    } catch {
      showError(`Your ${noun} didn't save. Please try again.`)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!(await confirm({ title: `Delete this ${noun}?`, text: "This can't be undone.", button: 'Delete' }))) return
    try {
      await onDelete()
    } catch {
      showError(`Your ${noun} wasn't deleted. Please try again.`)
    }
  }

  if (draft !== null) {
    return (
      <form onSubmit={handleSave} className="flex flex-wrap gap-2 my-1">
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          aria-label={`Edit your ${noun}`}
          autoFocus
          className="flex-1 min-w-40 px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
        />
        <button type="submit" disabled={saving || !draft.trim()} className="px-3 py-2 text-sm bg-purple-700 text-white rounded-lg hover:bg-purple-800 disabled:opacity-50">
          Save
        </button>
        <button type="button" onClick={() => setDraft(null)} className="px-3 py-2 text-sm text-zinc-400 bg-zinc-800 rounded-lg hover:bg-zinc-700">
          Cancel
        </button>
      </form>
    )
  }

  return (
    <>
      <span className={`wrap-anywhere ${className}`}>{body}</span>
      {canEdit && (
        <span className="inline-flex gap-3 ml-3">
          <button type="button" onClick={() => setDraft(body)} className={`${ACTION_CLASS} hover:text-[#B68EDA]`}>Edit</button>
          <button type="button" onClick={handleDelete} className={`${ACTION_CLASS} hover:text-red-400`}>Delete</button>
        </span>
      )}
    </>
  )
}

export default PostText
