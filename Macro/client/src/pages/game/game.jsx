import { useState, useEffect, useRef } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import {
  getGame,
  getGameReviews,
  getUserCatalog,
  postReview,
  updateReview,
  deleteReview,
  likeReview,
  getReviewReplies,
  postReply,
  updateReply,
  deleteReply,
  getMe,
  getTagFollows,
  followTag,
  unfollowTag,
  getGameGuides
} from '../../api'
import Header from '../../components/header/header'
import ReviewForm from '../../components/ReviewForm'
import ShareDialog from '../../components/share/ShareDialog'
import PostText from '../../components/PostText'
import NotFound from '../../components/NotFound'
import CatalogSelect from '../../components/CatalogSelect'
import CatalogDialog from '../../components/CatalogDialog'
import AddToPlaylistDialog from '../../components/AddToPlaylistDialog'
import { useMessages } from '../../components/messagesContext'
import LoginPrompt from '../../components/LoginPrompt'
import { useLogin } from '../../components/useLogin'

// Constants 
const STATUS_CODES = {
  0: 'Released',
  2: 'Alpha',
  3: 'Beta',
  4: 'Early Access',
  5: 'Offline',
  6: 'Cancelled',
  7: 'Rumoured',
  8: 'Delisted',
}

const CATEGORY_CODES = {
  0: null,
  1: 'DLC',
  2: 'Expansion',
  3: 'Bundle',
  4: 'Standalone Expansion',
  5: 'Mod',
  6: 'Episode',
  7: 'Season',
  8: 'Remake',
  9: 'Remaster',
  10: 'Expanded Game',
  11: 'Port',
  12: 'Fork',
  13: 'Add-on',
  14: 'Update',
}

function formatDate(timestamp) {
  if (!timestamp) return 'TBA'
  return new Date(timestamp * 1000).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

// Tag button 
function TagButton({ label, following, onClick, variant = 'purple' }) {
  const colors = {
    purple: following
      ? 'bg-purple-700 border-purple-500 text-white'
      : 'bg-[#1a1025] border-purple-900/40 text-[#B68EDA] hover:border-purple-500',
    gray: following
      ? 'bg-zinc-600 border-zinc-500 text-white'
      : 'bg-[#1a1025] border-zinc-700/40 text-zinc-400 hover:border-zinc-500',
  }
  return (
    <button
      onClick={onClick}
      className={`text-xs px-2 py-1 rounded-full border transition-colors ${colors[variant]}`}
    >
      {following ? '✓ ' : '+ '}{label}
    </button>
  )
}

// Review card, highlighted when opened from the feed
function ReviewCard({ review, signedIn, currentUserId, onLike, onEdit, onDelete, onShare, linked, linkedReplyId }) {
  const isMine = review.user_id === currentUserId
  const [editing, setEditing] = useState(false)
  const [showReplies, setShowReplies] = useState(false)
  const [replies, setReplies] = useState([])
  const [replyBody, setReplyBody] = useState('')
  const [submittingReply, setSubmittingReply] = useState(false)
  const [liked, setLiked] = useState(Boolean(review.liked_by_me))
  const [submittingLike, setSubmittingLike] = useState(false)
  const [likeCount, setLikeCount] = useState(review.like_count || 0)
  const { goToLogin } = useLogin()
  const cardRef = useRef(null)
  const linkedReplyRef = useRef(null)

  useEffect(() => {
    if (!linked) return
    cardRef.current.scrollIntoView()
    if (!linkedReplyId) return

    let ignore = false
    getReviewReplies(review.id)
      .then(data => {
        if (ignore) return
        setReplies(data)
        setShowReplies(true)
      })
      .catch(console.error)
    return () => { ignore = true }
  }, [linked, linkedReplyId, review.id])

  // Scroll to the linked reply
  const linkedReplyShown = showReplies && replies.some(r => r.id === linkedReplyId)
  useEffect(() => {
    if (linkedReplyShown) linkedReplyRef.current.scrollIntoView({ block: 'center' })
  }, [linkedReplyShown])

  async function handleLike() {
    if (!signedIn) return goToLogin()
    if (!currentUserId) return
    setSubmittingLike(true)
    const result = await onLike(review.id)
    setSubmittingLike(false)
    if (!result) return // request failed
    if (result.liked) {
      setLiked(true)
      setLikeCount(prev => prev + 1)
    } else {
      setLiked(false)
      setLikeCount(prev => Math.max(0, prev - 1))
    }
  }
  
  async function loadReplies() {
    if (!showReplies) {
      const data = await getReviewReplies(review.id)
      setReplies(data)
    }
    setShowReplies(!showReplies)
  }

  async function handleReplySubmit(e) {
    e.preventDefault()
    if (!replyBody.trim()) return
    setSubmittingReply(true)
    try {
      await postReply(review.id, replyBody)
      const data = await getReviewReplies(review.id)
      setReplies(data)
      setReplyBody('')
    } finally {
      setSubmittingReply(false)
    }
  }

  return (
    <div
      ref={cardRef}
      className={`scroll-mt-6 bg-[#1a1025] rounded-xl p-5 border ${linked ? 'border-purple-500' : 'border-purple-900/30'}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          {review.avatar_url ? (
            <img
              src={review.avatar_url}
              className="w-8 h-8 rounded-full object-cover"
              alt={review.username}
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-purple-800 flex items-center justify-center text-white text-xs font-bold">
              {review.username?.[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <Link
              to={`/users/${review.user_id}`}
              className="text-[#B68EDA] text-sm font-medium hover:underline"
            >
              {review.display_name || review.username}
            </Link>
            <p className="text-zinc-500 text-xs">
              {new Date(review.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>
        {review.rating && (
          <span className="text-white font-bold text-lg">
            {review.rating}
            <span className="text-zinc-500 text-sm">/10</span>
          </span>
        )}
      </div>

      {editing ? (
        <div className="mb-4">
          <ReviewForm
            review={review}
            button="Save"
            onSubmit={async (rating, body) => {
              await onEdit(review.id, rating, body)
              setEditing(false)
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : review.body && (
        <p className="text-zinc-300 text-sm leading-relaxed mb-4 wrap-anywhere">
          {review.body}
        </p>
      )}

      <div className="flex items-center gap-4">
        <button
          onClick={handleLike}
          disabled={submittingLike}
          aria-pressed={liked}
          className={`text-xs transition-colors ${
            liked ? 'text-purple-400' : 'text-zinc-500 hover:text-purple-400'
          }`}
        >
          ♥ {likeCount > 0 ? likeCount : ''} {liked ? 'Liked' : 'Like'}
        </button>
        <button
          onClick={loadReplies}
          className="text-zinc-500 hover:text-purple-400 text-xs transition-colors"
        >
          💬 {showReplies ? 'Hide replies' : 'Replies'}
        </button>
        {isMine && !editing && (
          <>
            <button
              onClick={onShare}
              className="ml-auto text-zinc-500 hover:text-purple-400 text-xs transition-colors"
            >
              Share
            </button>
            <button
              onClick={() => setEditing(true)}
              className="text-zinc-500 hover:text-purple-400 text-xs transition-colors"
            >
              Edit
            </button>
            <button
              onClick={() => onDelete(review.id)}
              className="text-zinc-500 hover:text-red-400 text-xs transition-colors"
            >
              Delete
            </button>
          </>
        )}
      </div>

      {showReplies && (
        <div className="mt-4 pl-4 border-l border-purple-900/40 space-y-3">
          {replies.map(reply => (
            <div
              key={reply.id}
              ref={reply.id === linkedReplyId ? linkedReplyRef : undefined}
              className={`text-sm ${reply.id === linkedReplyId ? 'bg-purple-500/15 rounded-lg px-3 py-2' : ''}`}
            >
              <span className="text-[#B68EDA] font-medium">
                {reply.display_name || reply.username}
              </span>
              <PostText
                body={reply.body}
                noun="reply"
                className="text-zinc-400 ml-2"
                canEdit={reply.user_id === currentUserId}
                onSave={async body => {
                  await updateReply(reply.id, body)
                  setReplies(prev => prev.map(r => (r.id === reply.id ? { ...r, body } : r)))
                }}
                onDelete={async () => {
                  await deleteReply(reply.id)
                  setReplies(prev => prev.filter(r => r.id !== reply.id))
                }}
              />
            </div>
          ))}
          {currentUserId && (
            <form onSubmit={handleReplySubmit} className="flex gap-2 mt-3">
              <input
                value={replyBody}
                onChange={e => setReplyBody(e.target.value)}
                placeholder="Write a reply..."
                className="flex-1 px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
              />
              <button
                type="submit"
                disabled={submittingReply}
                className="px-3 py-2 text-sm bg-purple-700 text-white rounded-lg hover:bg-purple-800 disabled:opacity-50"
              >
                Reply
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}

// Main game page 
function Game({ id, user, sqlUser }) {
  const [searchParams] = useSearchParams()
  const { goToLogin } = useLogin()
  const { confirm, showMessage, showError } = useMessages()

  // Core data
  const [game, setGame] = useState(null)
  const [reviews, setReviews] = useState([])
  // Counts every review, also hidden ones
  const [rating, setRating] = useState({ average: null, total: 0 })
  const [currentUser, setCurrentUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeScreenshot, setActiveScreenshot] = useState(0)

  // Tag follows
  const [tagFollows, setTagFollows] = useState([])

  // Catalog
  const [catalogEntry, setCatalogEntry] = useState(null)
  const [editingHours, setEditingHours] = useState(false)

  const [showPlaylistDialog, setShowPlaylistDialog] = useState(false)
  const [sharedReviews, setSharedReviews] = useState(null)

  const [guides, setGuides] = useState([])

  // Load data 
  useEffect(() => {
    async function load() {
      try {
        const [gameData, reviewsData] = await Promise.all([
          getGame(id),
          getGameReviews(id),
        ])
        setGame(gameData)
        showReviews(reviewsData)

        
        const guidesData = await getGameGuides(id)
        setGuides(guidesData)


        if (!user) return
        try {
          const me = await getMe()
          setCurrentUser(me)
          const [myTagFollows, catalog] = await Promise.all([
            getTagFollows(),
            getUserCatalog(me.id),
          ])
          setTagFollows(myTagFollows)

          // check if game is in catalog
          setCatalogEntry(catalog.find(e => e.igdb_id === id) || null)
        } catch {error}

      } catch (err) {
        setError(err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, user])

  // Tag follow helpers 
  function isFollowing(tagType, tagId) {
    return tagFollows.some(
      f => f.tag_type === tagType && f.tag_id === String(tagId)
    )
  }

  async function handleTagFollow(tagType, tagId, tagName) {
    if (!user) return goToLogin()
    if (!currentUser) return
    const sid = String(tagId)
    try {
      if (isFollowing(tagType, sid)) {
        await unfollowTag(tagType, sid)
        setTagFollows(prev =>
          prev.filter(f => !(f.tag_type === tagType && f.tag_id === sid))
        )
      } else {
        await followTag(tagType, sid, tagName)
        setTagFollows(prev => [
          ...prev,
          { tag_type: tagType, tag_id: sid, tag_name: tagName },
        ])
      }
    } catch (err) {
      console.error(err)
    }
  }

  //  Review handlers 
  function showReviews({ reviews: visible, average, total }) {
    setReviews(visible)
    setRating({ average, total })
  }

  async function handleReviewSubmit(rating, body) {
    await postReview(id, rating, body, game.title, game.cover_url)
    showReviews(await getGameReviews(id))
    showMessage('Review posted')
  }

  async function handleEditReview(reviewId, rating, body) {
    await updateReview(reviewId, rating, body)
    showReviews(await getGameReviews(id))
  }

  async function handleDeleteReview(reviewId) {
    const confirmed = await confirm({
      title: 'Delete your review?',
      text: "Its likes and replies will be deleted too. This can't be undone.",
      button: 'Delete',
    })
    if (!confirmed) return
    try {
      await deleteReview(reviewId)
      showReviews(await getGameReviews(id))
      showMessage('Review deleted')
    } catch {
      showError("Your review wasn't deleted. Please try again.")
    }
  }

  async function handleLikeReview(reviewId) {
  if (!currentUser) return
  try {
    const result = await likeReview(reviewId)
    return result
  } catch (err) {
    console.error(err)
  }
}

  function handleCatalogSaved(igdbId, status) {
    setCatalogEntry(prev => status
      ? { play_hours: 0, ...prev, igdb_id: igdbId, title: game.title, status }
      : null)
  }

  // Render guards 
  if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
      Loading...
    </div>
  )

  if (error?.status === 404) return (
    <NotFound title="Game not found" text="Macro doesn't have this game." user={user} sqlUser={sqlUser} />
  )

  if (error) return (
    <div className="flex justify-center items-center min-h-screen text-red-400">
      Error: {error.message}
    </div>
  )

  if (!game) return null

  const categoryLabel = CATEGORY_CODES[game.category]
  const statusLabel = STATUS_CODES[game.status]
  const avgRating = rating.average?.toFixed(1)
  const hiddenReviews = rating.total - reviews.length
  const hasReviewed = reviews.some(r => r.user_id === currentUser?.id)

  // JSX 
  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">
      <Header user={user} sqlUser={sqlUser}/>
      {/* Hero */}
      <div className="relative">
        {game.screenshots?.[0] && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-20 blur-sm"
            style={{ backgroundImage: `url(${game.screenshots[0]})` }}
          />
        )}
        <div className="relative z-10 max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row gap-6 md:gap-8">

          {/* Cover */}
          <div className="shrink-0">
            {game.cover_url ? (
              <img
                src={game.cover_url}
                alt={game.title}
                className="w-44 rounded-xl shadow-2xl shadow-purple-900/50"
              />
            ) : (
              <div className="w-44 h-60 bg-purple-900/30 rounded-xl flex items-center justify-center text-zinc-500 text-sm">
                No cover
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex flex-col justify-end gap-3">

            {/* Badges */}
            <div className="flex items-center gap-2 flex-wrap">
              {categoryLabel && (
                <span className="text-xs px-2 py-0.5 bg-purple-800/50 text-purple-300 rounded-full">
                  {categoryLabel}
                </span>
              )}
              {statusLabel && (
                <span className="text-xs px-2 py-0.5 bg-zinc-800 text-zinc-400 rounded-full">
                  {statusLabel}
                </span>
              )}
            </div>

            <h1 className="text-4xl font-bold text-white">{game.title}</h1>

            {/* Meta */}
            <div className="flex items-center gap-4 text-sm text-zinc-400 flex-wrap">
              {game.release_date && (
                <span>{formatDate(game.release_date)}</span>
              )}
              {game.developers?.length > 0 && (
                <span>{game.developers.map(d => d.name).join(', ')}</span>
              )}
              {avgRating && (
                <span className="text-[#B68EDA] font-bold text-base">
                  ★ {avgRating}
                  <span className="text-zinc-500 font-normal text-sm">
                    {' '}({rating.total} {rating.total === 1 ? 'review' : 'reviews'})
                  </span>
                </span>
              )}
              {game.total_rating && (
                <span className="text-zinc-500">
                  IGDB: {Math.round(game.total_rating)}/100
                </span>
              )}
            </div>

            {/* Genre + theme tags */}
            <div className="flex flex-wrap gap-2">
              {game.genres?.map(g => (
                <TagButton
                  key={g.id}
                  label={g.name}
                  following={isFollowing('genre', g.id)}
                  onClick={() => handleTagFollow('genre', g.id, g.name)}
                  variant="purple"
                />
              ))}
              {game.themes?.map(t => (
                <TagButton
                  key={t.id}
                  label={t.name}
                  following={isFollowing('theme', t.id)}
                  onClick={() => handleTagFollow('theme', t.id, t.name)}
                  variant="purple"
                />
              ))}
            </div>

            {/* Platform tags */}
            <div className="flex flex-wrap gap-2">
              {game.platforms?.map(p => (
                <TagButton
                  key={p.id}
                  label={p.name}
                  following={isFollowing('platform', p.id)}
                  onClick={() => handleTagFollow('platform', p.id, p.name)}
                  variant="gray"
                />
              ))}
            </div>

            {/* Keyword tags — capped at 8 */}
            {game.keywords?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {game.keywords.slice(0, 8).map(k => (
                  <TagButton
                    key={k.id}
                    label={k.name}
                    following={isFollowing('keyword', k.id)}
                    onClick={() => handleTagFollow('keyword', k.id, k.name)}
                    variant="gray"
                  />
                ))}
              </div>
            )}

            {/* Action buttons */}
            {!user && (
              <LoginPrompt>to add this game to your catalog or a playlist.</LoginPrompt>
            )}
            <div className="flex gap-3 mt-2 flex-wrap empty:hidden">
              {currentUser && (
                <>
                  <CatalogSelect game={{ ...game, igdb_id: id }} status={catalogEntry?.status} onSaved={handleCatalogSaved} />
                  {catalogEntry && (
                    <button
                      onClick={() => setEditingHours(true)}
                      className="px-4 py-2 text-sm bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-700 transition-colors"
                    >
                      {catalogEntry.play_hours > 0
                        ? `${catalogEntry.play_hours.toLocaleString()} h played`
                        : 'Add hours'}
                    </button>
                  )}
                  <button
                    onClick={() => setShowPlaylistDialog(true)}
                    className="px-4 py-2 text-sm bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-700 transition-colors"
                  >
                    + Playlist
                  </button>
                  <Link
                    to={`/guides/new?igdbId=${id}&gameTitle=${encodeURIComponent(game.title)}&gameCoverUrl=${encodeURIComponent(game.cover_url || '')}`}
                    className="px-4 py-2 text-sm bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-700 transition-colors"
                  >
                    Write Guide
                  </Link>
                </>
              )}
              {game.websites?.map(w => (
                <a
                  key={w.type}
                  href={w.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 text-sm bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-700 transition-colors capitalize"
                >
                  {w.type}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 md:grid-cols-3 gap-8">

        {/* Left column. Similar games come last on phones */}
        <div className="contents md:block md:space-y-6">

          {/* Summary */}
          {game.summary && (
            <div>
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                About
              </h3>
              <p className="text-zinc-300 text-sm leading-relaxed">
                {game.summary}
              </p>
            </div>
          )}

          {/* Details */}
          <div>
            <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
              Details
            </h3>
            <div className="space-y-3 text-sm">
              {game.developers?.length > 0 && (
                <div>
                  <span className="text-zinc-500 block mb-1">Developer</span>
                  <div className="flex flex-wrap gap-1">
                    {game.developers.map(d => (
                      <TagButton
                        key={d.id}
                        label={d.name}
                        following={isFollowing('developer', d.id)}
                        onClick={() => handleTagFollow('developer', d.id, d.name)}
                        variant="gray"
                      />
                    ))}
                  </div>
                </div>
              )}
              {game.publishers?.length > 0 && (
                <div>
                  <span className="text-zinc-500">Publisher </span>
                  <span className="text-zinc-200">
                    {game.publishers.map(p => p.name).join(', ')}
                  </span>
                </div>
              )}
              {game.collection && (
                <div>
                  <span className="text-zinc-500 block mb-1">Series</span>
                  <TagButton
                    label={
                      typeof game.collection === 'object'
                        ? game.collection.name
                        : game.collection
                    }
                    following={isFollowing(
                      'collection',
                      typeof game.collection === 'object'
                        ? game.collection.id
                        : game.collection
                    )}
                    onClick={() =>
                      handleTagFollow(
                        'collection',
                        typeof game.collection === 'object'
                          ? game.collection.id
                          : game.collection,
                        typeof game.collection === 'object'
                          ? game.collection.name
                          : game.collection
                      )
                    }
                    variant="gray"
                  />
                </div>
              )}
              {game.franchise && (
                <div>
                  <span className="text-zinc-500 block mb-1">Franchise</span>
                  <TagButton
                    label={
                      typeof game.franchise === 'object'
                        ? game.franchise.name
                        : game.franchise
                    }
                    following={isFollowing(
                      'franchise',
                      typeof game.franchise === 'object'
                        ? game.franchise.id
                        : game.franchise
                    )}
                    onClick={() =>
                      handleTagFollow(
                        'franchise',
                        typeof game.franchise === 'object'
                          ? game.franchise.id
                          : game.franchise,
                        typeof game.franchise === 'object'
                          ? game.franchise.name
                          : game.franchise
                      )
                    }
                    variant="gray"
                  />
                </div>
              )}
              {game.game_modes?.length > 0 && (
                <div>
                  <span className="text-zinc-500">Modes </span>
                  <span className="text-zinc-200">
                    {game.game_modes.map(m => m.name).join(', ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Similar games */}
          {game.similar_games?.length > 0 && (
            <div className="order-last md:order-none">
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
                Similar Games
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {game.similar_games.slice(0, 6).map(g => (
                  <Link key={g.id} to={`/games/${g.id}`}>
                    {g.cover_url ? (
                      <img
                        src={g.cover_url}
                        alt={g.title}
                        className="w-full rounded-lg hover:opacity-80 transition-opacity"
                        title={g.title}
                      />
                    ) : (
                      <div className="w-full aspect-[3/4] bg-zinc-800 rounded-lg flex items-center justify-center text-zinc-600 text-xs text-center p-1">
                        {g.title}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="md:col-span-2 space-y-8">

          {/* Screenshots */}
          {game.screenshots?.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
                Screenshots
              </h3>
              <img
                src={game.screenshots[activeScreenshot]}
                alt="Screenshot"
                className="w-full aspect-[auto_16/9] rounded-xl mb-2"
              />
              {/* p-0.5 leaves room for the 2px selection ring*/}
              <div className="flex gap-2 overflow-x-auto -mx-0.5 p-0.5 pb-2 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent]">
                {game.screenshots.map((s, i) => (
                  <img
                    key={i}
                    src={s}
                    alt={`Screenshot ${i + 1}`}
                    onClick={() => setActiveScreenshot(i)}
                    className={`w-24 h-14 object-cover rounded-lg cursor-pointer shrink-0 transition-opacity ${
                      i === activeScreenshot
                        ? 'ring-2 ring-purple-500 opacity-100'
                        : 'opacity-50 hover:opacity-80'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {!user && (
            <LoginPrompt>to write a review.</LoginPrompt>
          )}

          {/* Write a review */}
          {currentUser && !hasReviewed && (
            <div>
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
                Write a Review
              </h3>
              <ReviewForm button="Submit Review" onSubmit={handleReviewSubmit} />
            </div>
          )}

          {/* Reviews list */}
          <div>
            <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
              Reviews {rating.total > 0 && `(${rating.total})`}
            </h3>
            {reviews.length === 0 ? (
              hiddenReviews === 0 && (
                <p className="text-zinc-500 text-sm">
                  No reviews yet. Be the first!
                </p>
              )
            ) : (
              <div className="space-y-4">
                {reviews.map(review => (
                  <ReviewCard
                    key={review.id}
                    review={review}
                    signedIn={Boolean(user)}
                    currentUserId={currentUser?.id}
                    onLike={handleLikeReview}
                    onEdit={handleEditReview}
                    onDelete={handleDeleteReview}
                    onShare={() => setSharedReviews([{ ...review, title: game.title, cover_url: game.cover_url }])}
                    linked={review.id === searchParams.get('review')}
                    linkedReplyId={review.id === searchParams.get('review') ? searchParams.get('reply') : null}
                  />
                ))}
              </div>
            )}
            {hiddenReviews > 0 && (
              <p className="mt-4 text-zinc-500 text-sm">
                {hiddenReviews === 1 ? '1 review is from a private account.' : `${hiddenReviews} reviews are from private accounts.`}
              </p>
            )}
          </div>
        </div>
      </div>
      {sharedReviews && (
        <ShareDialog
          user={currentUser}
          reviews={sharedReviews}
          reviewId={sharedReviews[0].id}
          onClose={() => setSharedReviews(null)}
        />
      )}
      {/* Guides */}
      {guides.length > 0 && (
        <div className="max-w-6xl mx-auto px-6 pb-8">
          <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
            Guides ({guides.length})
          </h3>
          <div className="space-y-3">
            {guides.map(guide => (
              <Link
                key={guide.id}
                to={`/guides/${guide.id}`}
                className="flex items-start gap-4 bg-[#1a1025] border border-purple-900/30 rounded-xl p-4 hover:border-purple-500/50 transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <h4 className="text-white font-medium group-hover:text-[#B68EDA] transition-colors">
                    {guide.title}
                  </h4>
                  {guide.summary && (
                    <p className="text-zinc-500 text-sm mt-1 line-clamp-2">
                      {guide.summary}
                    </p>
                  )}
                  <div className="flex items-center gap-3 mt-2 text-xs text-zinc-600">
                    <span>{guide.display_name || guide.username}</span>
                    <span>{guide.like_count || 0} likes</span>
                    <span>{guide.view_count || 0} views</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
      {showPlaylistDialog && (
        <AddToPlaylistDialog
          userId={currentUser.id}
          game={{ ...game, igdb_id: id }}
          onClose={() => setShowPlaylistDialog(false)}
        />
      )}
      {editingHours && (
        <CatalogDialog
          entry={catalogEntry}
          onSaved={entry => {
            setCatalogEntry(entry)
            setEditingHours(false)
          }}
          onRemoved={() => {
            setCatalogEntry(null)
            setEditingHours(false)
          }}
          onClose={() => setEditingHours(false)}
        />
      )}
    </div>
  )
}

// Starts fresh for each game
function GamePage(props) {
  const { id } = useParams()
  return <Game key={id} id={id} {...props} />
}

export default GamePage