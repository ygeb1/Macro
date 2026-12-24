import { useState } from 'react'
import RatingPicker from './RatingPicker'

function ReviewForm({ review, button, onSubmit, onCancel }) {
  const [rating, setRating] = useState(review?.rating || '')
  const [body, setBody] = useState(review?.body || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (!rating) return setError('Please choose a rating')
    setError('')
    setSaving(true)
    try {
      await onSubmit(rating, body)
    } catch (err) {
      setError(err.status === 409 ? 'You already reviewed this game.' : "Your review didn't save. Please try again.")
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <RatingPicker value={rating} onChange={setRating} />
      <textarea
        value={body}
        onChange={e => setBody(e.target.value)}
        aria-label="Your review"
        placeholder="Write your review..."
        rows={4}
        className="w-full px-4 py-3 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500 resize-none"
      />
      {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2 bg-purple-700 text-white text-sm rounded-lg hover:bg-purple-800 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : button}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm text-zinc-400 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export default ReviewForm
