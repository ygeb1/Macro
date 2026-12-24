import { useState } from 'react'
import { Link } from 'react-router-dom'
import ReviewForm from './ReviewForm'

const ACTION = 'transition-colors cursor-pointer'

// The buttons only show when onEdit is given
function ProfileReview({ review, onEdit, onDelete, onShare }) {
  const [editing, setEditing] = useState(false)
  const title = review.title || `Game #${review.igdb_id}`

  return (
    <div className="flex items-start gap-4 bg-[#1a1025] rounded-xl p-4 border border-purple-900/30">
      {/* The title is the link for keyboards and screen readers */}
      <Link to={`/games/${review.igdb_id}`} tabIndex={-1} aria-hidden="true" className="shrink-0 w-16 sm:w-20">
        {review.cover_url ? (
          <img
            src={review.cover_url}
            alt=""
            loading="lazy"
            className="w-full aspect-3/4 object-cover rounded-lg hover:opacity-80 transition-opacity"
          />
        ) : (
          <div className="aspect-3/4 bg-purple-900/20 rounded-lg flex items-center justify-center text-zinc-700 text-xs">?</div>
        )}
      </Link>

      <div className="flex-1 min-w-0 min-h-21 sm:min-h-27 flex flex-col">
        <div className="flex items-start justify-between gap-3 mb-2">
          <Link to={`/games/${review.igdb_id}`} className="text-[#B68EDA] font-medium wrap-anywhere hover:underline">
            {title}
          </Link>
          {review.rating && !editing && (
            <span className="text-white font-bold">
              {review.rating}
              <span className="text-zinc-500 text-sm">/10</span>
            </span>
          )}
        </div>
        {editing ? (
          <ReviewForm
            review={review}
            button="Save"
            onSubmit={async (rating, body) => {
              await onEdit(review.id, rating, body)
              setEditing(false)
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <>
            {review.body && (
              <p className="text-zinc-300 text-sm leading-relaxed wrap-anywhere">{review.body}</p>
            )}
            <div className="flex items-center gap-4 mt-auto pt-2 text-xs text-zinc-600">
              <span className="mr-auto">{new Date(review.created_at).toLocaleDateString()}</span>
              {onEdit && (
                <>
                  <button type="button" onClick={onShare} className={`${ACTION} hover:text-[#B68EDA]`}>Share</button>
                  <button type="button" onClick={() => setEditing(true)} className={`${ACTION} hover:text-[#B68EDA]`}>Edit</button>
                  <button type="button" onClick={() => onDelete(review.id)} className={`${ACTION} hover:text-red-400`}>Delete</button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default ProfileReview
