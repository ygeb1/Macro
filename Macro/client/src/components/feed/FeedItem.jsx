import { Link } from 'react-router-dom'
import ReviewThread from './ReviewThread'

function FeedItem({ item }) {
  const {
    type,
    actor_username,
    actor_display_name,
    actor_avatar_url,
    actor_id,
    igdb_id,
    review_game_title,
    review_game_cover,
    review_body,
    review_rating,
    guide_title,
    guide_summary,
    guide_id,
    guide_game_title,
    guide_game_cover,
    created_at,
    is_friend,
    playlist_id,
    playlist_title,
    playlist_cover_previews,
    playlist_game_count,
  } = item

  const actorName = actor_display_name || actor_username
  const gameTitle = review_game_title || guide_game_title
  const gameCover = review_game_cover || guide_game_cover

  function getActionText() {
    switch (type) {
      case 'review': return 'reviewed'
      case 'catalog_add': return 'added to their catalog'
      case 'like': return gameTitle ? 'liked a review of' : 'liked a review'
      case 'reply': return gameTitle ? 'replied to a review of' : 'replied to a review'
      case 'guide_publish': return 'published a guide for'
      case 'playlist_create': return 'created a playlist'
      case 'playlist_update': return 'added games to a playlist'
      default: return 'did something with'
    }
  }

  function timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - new Date(timestamp)) / 1000)
    if (seconds < 60) return `${seconds}s`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`
    return `${Math.floor(seconds / 86400)}d`
  }

  return (
    <div className="bg-[#160f20] border border-purple-900/20 rounded-xl p-4 hover:border-purple-900/40 transition-colors">

      {/* Actor row */}
      <div className="flex items-center gap-3 mb-3">
        <Link to={`/users/${actor_id}`}>
          {actor_avatar_url ? (
            <img
              src={actor_avatar_url}
              className="w-9 h-9 rounded-full object-cover"
              alt={actor_username}
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-purple-900 flex items-center justify-center text-white text-sm font-bold">
              {actor_username?.[0]?.toUpperCase()}
            </div>
          )}
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 flex-wrap text-sm">
            <Link
              to={`/users/${actor_id}`}
              className="text-white font-medium hover:text-[#B68EDA] transition-colors"
            >
              {actorName}
            </Link>
            <span className="text-zinc-500">{getActionText()}</span>

            {gameTitle && type !== 'guide_publish' && (
              <Link
                to={`/games/${igdb_id}`}
                className="text-[#B68EDA] font-medium hover:underline truncate"
              >
                {gameTitle}
              </Link>
            )}


            {type === 'guide_publish' && (
              <span className="flex items-center gap-1 truncate">
                {gameTitle && guide_id &&(
                  <Link
                    to={`/games/${igdb_id}`}
                    className="text-[#B68EDA] font-medium hover:underline"
                  >
                    {gameTitle}
                  </Link>
                )}
                {gameTitle && guide_title && <span className="text-zinc-500">:</span>}
                {guide_title && (
                  <Link
                    to={`/guides/${guide_id}`}
                    className="text-[#B68EDA] font-medium hover:underline"
                  >
                    {guide_title}
                  </Link>
                )}
              </span>
            )}
          </div>
          <span className="text-zinc-600 text-xs">{timeAgo(created_at)}</span>
        </div>

        {/* Game cover thumbnail */}
        {gameCover && (
          <Link to={`/games/${igdb_id}`} className="shrink-0">
            <img
              src={gameCover}
              alt={gameTitle}
              className="w-10 h-14 object-cover rounded-lg"
            />
          </Link>
        )}
      </div>

      {/* Review content */}
      {type === 'review' && (
        <div className="ml-12">
          {review_rating && (
            <span className="text-white font-bold text-sm">
              {review_rating}
              <span className="text-zinc-500">/10</span>
            </span>
          )}
          {review_body && (
            <p className="text-zinc-300 text-sm mt-1 leading-relaxed line-clamp-3">
              {review_body}
            </p>
          )}
        </div>
      )}

      {/* The review that was liked or replied to */}
      {(type === 'like' || type === 'reply') && <ReviewThread item={item} />}

      {/* Catalog add */}
      {type === 'catalog_add' && gameTitle && (
        <div className="ml-12 mt-1">
          <span className="text-zinc-500 text-xs">
            Added to catalog
          </span>
        </div>
      )}

      {/* Playlist */}
      {playlist_title && (
        <div className="ml-12 mt-2">
          <Link
            to={`/playlists/${playlist_id}`}
            className="flex items-center gap-3 bg-zinc-800/50 rounded-lg p-3 hover:bg-zinc-800 transition-colors group"
          >
            {/* Mini cover grid */}
            {playlist_cover_previews?.length > 0 && (
              <div className="flex h-16 shrink-0 rounded overflow-hidden">
                {playlist_cover_previews.slice(0, 4).map((url, i) => (
                  <img
                    key={i}
                    src={url}
                    alt=""
                    className="w-10 sm:w-12 object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                  />
                ))}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-white text-sm font-medium group-hover:text-[#B68EDA] transition-colors truncate">
                {playlist_title}
              </p>
              {playlist_game_count > 0 && (
                <p className="text-zinc-500 text-xs">
                  {playlist_game_count} game{playlist_game_count !== 1 ? 's' : ''}
                </p>
              )}
            </div>
          </Link>
        </div>
      )}

      {/* Guide content */}
      {type === 'guide_publish' && guide_summary && (
        <div className="ml-12 mt-2">
          <Link
            to={`/guides/${guide_id}`}
            className="block bg-zinc-800/50 rounded-lg p-3 hover:bg-zinc-800 transition-colors"
          >
            <p className="text-zinc-500 text-xs mt-1 line-clamp-2">
              {guide_summary}
            </p>
          </Link>
        </div>
      )}

      {/* Viral badge */}
      {is_friend === 0 && (
        <div className="ml-12 mt-2">
          <span className="text-xs text-purple-400 bg-purple-900/20 px-2 py-0.5 rounded-full">
            Trending in your interests
          </span>
        </div>
      )}
    </div>
  )
}

export default FeedItem