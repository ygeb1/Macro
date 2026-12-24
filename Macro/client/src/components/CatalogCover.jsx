import { Link } from 'react-router-dom'

// The edit button only shows when onEdit is given
function CatalogCover({ entry, onEdit }) {
  return (
    <div className="relative group">
      <Link to={`/games/${entry.igdb_id}`}>
        {entry.cover_url ? (
          <img
            src={entry.cover_url}
            alt={entry.title}
            className="w-full aspect-[3/4] object-cover rounded-lg hover:opacity-80 transition-opacity"
          />
        ) : (
          <div className="aspect-[3/4] bg-purple-900/20 rounded-lg flex items-center justify-center text-zinc-600 text-xs text-center p-1">
            {entry.title || entry.igdb_id}
          </div>
        )}
      </Link>
      {entry.play_hours > 0 && (
        <p className="mt-1 text-xs text-center text-zinc-500">{entry.play_hours.toLocaleString()} h</p>
      )}
      {onEdit && (
        // Touch screens can't hover, so the button always shows there
        <button
          type="button"
          onClick={() => onEdit(entry)}
          aria-label={`Edit ${entry.title || 'game'} in your catalog`}
          className="absolute top-1 right-1 flex items-center justify-center w-7 h-7 rounded-full bg-black/75 text-white hover:bg-purple-700 pointer-fine:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />
          </svg>
        </button>
      )}
    </div>
  )
}

export default CatalogCover
