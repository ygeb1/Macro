import { Link } from 'react-router-dom'

function PlaylistCard({ playlist }) {
  const covers = playlist.cover_previews || []
  const gameCount = playlist.game_count || 0

  return (
    <Link
      to={`/playlists/${playlist.id}`}
      className="bg-[#1a1025] rounded-xl border border-purple-900/30 hover:border-purple-500/50 transition-colors overflow-hidden group"
    >
      {/* Cover grid */}
      <div className="relative h-24 bg-purple-900/10 overflow-hidden">
        {covers.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center text-zinc-700 text-sm">
            No covers yet
          </div>
        ) : covers.length === 1 ? (
          <img
            src={covers[0]}
            alt=""
            className="w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity"
          />
        ) : (
          <div className="flex h-full">
            {covers.slice(0, 4).map((url, i) => (
              <img
                key={i}
                src={url}
                alt=""
                className="flex-1 object-cover opacity-60 group-hover:opacity-80 transition-opacity"
                style={{ minWidth: 0 }}
              />
            ))}
          </div>
        )}

        {/* Game count overlay */}
        <div className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-full">
          {gameCount} game{gameCount !== 1 ? 's' : ''}
        </div>
      </div>

      {/* Info */}
      <div className="p-3">
        <h4 className="text-white font-medium text-sm group-hover:text-[#B68EDA] transition-colors truncate">
          {playlist.title}
        </h4>
        {playlist.description && (
          <p className="text-zinc-500 text-xs mt-0.5 line-clamp-1">
            {playlist.description}
          </p>
        )}
        <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-600">
          {playlist.like_count > 0 && (
            <span>♥ {playlist.like_count}</span>
          )}
          <span className="truncate">{playlist.display_name || playlist.username}</span>
          {playlist.visibility === 'private' && <span className="text-yellow-500">Private</span>}
        </div>
      </div>
    </Link>
  )
}

export default PlaylistCard