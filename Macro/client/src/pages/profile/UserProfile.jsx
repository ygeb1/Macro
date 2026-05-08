import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { heroImg, } from '../../assets/assets.js'
import {
  getUser,
  getUserCatalog,
  getUserReviews,
  getPlaylists,
  followUser,
  unfollowUser,
  getFollowStatus,
  getGuides,
} from '../../api'
import {Button} from "@material-tailwind/react";


const STATUS_LABELS = {
  playing: 'Playing',
  completed: 'Completed',
  dropped: 'Dropped',
  want_to_play: 'Want to Play',
}

function UserProfile({ user: currentUser }) {
  const nav = useNavigate();
  const { id } = useParams()
  const [profile, setProfile] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [reviews, setReviews] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [guides, setGuides] = useState([])
  const [followStatus, setFollowStatus] = useState({
    is_following: false,
    follows_you: false,
    is_mutual: false,
  })
  const [activeTab, setActiveTab] = useState('catalog')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [followLoading, setFollowLoading] = useState(false)

  const isOwnProfile = currentUser?.uid === profile?.firebase_uid

  useEffect(() => {
    async function load() {
      try {
        const [profileData, catalogData, reviewsData, playlistsData, guidesData] =
          await Promise.all([
            getUser(id),
            getUserCatalog(id),
            getUserReviews(id),
            getPlaylists(id),
            getGuides({ userId: id }),
          ])
        setProfile(profileData)
        setCatalog(catalogData)
        setReviews(reviewsData)
        setPlaylists(playlistsData)
        setGuides(guidesData)

        if (currentUser) {
          try {
            const status = await getFollowStatus(id)
            setFollowStatus(status)
          } catch {console.error();
          }
        }
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, currentUser])

  async function handleFollowToggle() {
    if (!currentUser || followLoading) return
    setFollowLoading(true)
    try {
      if (followStatus.is_following) {
        await unfollowUser(id)
        setFollowStatus(prev => ({
          ...prev,
          is_following: false,
          is_mutual: false,
        }))
      } else {
        await followUser(id)
        setFollowStatus(prev => ({
          ...prev,
          is_following: true,
          is_mutual: prev.follows_you,
        }))
      }
    } catch (err) {
      alert(err.message)
    } finally {
      setFollowLoading(false)
    }
  }

  if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
      Loading...
    </div>
  )

  if (error) return (
    <div className="flex justify-center items-center min-h-screen text-red-400">
      Error: {error}
    </div>
  )

  if (!profile) return null

  const catalogByStatus = catalog.reduce((acc, entry) => {
    const status = entry.status || 'other'
    if (!acc[status]) acc[status] = []
    acc[status].push(entry)
    return acc
  }, {})

  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">
      
      {/* Profile header */}
      <div className="bg-[#160f20] border-b border-purple-900/30">
        
        <div className="max-w-5xl mx-auto px-6 py-8 flex items-start gap-6">
          <div className="absolute left-4 flex items-center z-6 drop-shadow-[0_0_2px_#B68EDA]">
            <Button className="cursor-pointer" onClick={() => nav('/dashboard')}><img className="w-43.75" src={heroImg} /></Button>
          </div>
          {/* Avatar */}
          <div className="shrink-0">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                className="w-24 h-24 rounded-full object-cover ring-2 ring-purple-500"
                alt={profile.username}
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-purple-900 flex items-center justify-center text-3xl font-bold text-white ring-2 ring-purple-500">
                {profile.username?.[0]?.toUpperCase()}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1">
            <div className="flex items-center gap-4 flex-wrap">
              <h1 className="text-2xl font-bold text-white">
                {profile.display_name || profile.username}
              </h1>
              <span className="text-zinc-500 text-sm">@{profile.username}</span>
              {profile.status && (
                <span className="text-sm text-[#B68EDA] bg-purple-900/30 px-3 py-1 rounded-full">
                  {profile.status}
                </span>
              )}
              {followStatus.is_mutual && (
                <span className="text-sm text-green-400 bg-green-900/20 px-3 py-1 rounded-full border border-green-900/40">
                  Friends
                </span>
              )}
              {!followStatus.is_mutual && followStatus.follows_you && (
                <span className="text-sm text-zinc-400 bg-zinc-800 px-3 py-1 rounded-full">
                  Follows you
                </span>
              )}
            </div>

            {profile.bio && (
              <p className="text-zinc-400 mt-2 text-sm max-w-lg">{profile.bio}</p>
            )}

            {/* Stats */}
            <div className="flex gap-6 mt-4 text-sm flex-wrap">
              <div>
                <span className="text-white font-bold">{catalog.length}</span>
                <span className="text-zinc-500 ml-1">games</span>
              </div>
              <div>
                <span className="text-white font-bold">{reviews.length}</span>
                <span className="text-zinc-500 ml-1">reviews</span>
              </div>
              <div>
                <span className="text-white font-bold">{guides.length}</span>
                <span className="text-zinc-500 ml-1">guides</span>
              </div>
              <div>
                <span className="text-white font-bold">{playlists.length}</span>
                <span className="text-zinc-500 ml-1">playlists</span>
              </div>
              {profile.follower_count !== undefined && (
                <div>
                  <span className="text-white font-bold">{profile.follower_count}</span>
                  <span className="text-zinc-500 ml-1">followers</span>
                </div>
              )}
              {profile.following_count !== undefined && (
                <div>
                  <span className="text-white font-bold">{profile.following_count}</span>
                  <span className="text-zinc-500 ml-1">following</span>
                </div>
              )}
            </div>

            {/* Actions */}
            {currentUser && !isOwnProfile && (
              <div className="mt-4 flex gap-3">
                <button
                  onClick={handleFollowToggle}
                  disabled={followLoading}
                  className={`px-4 py-2 text-sm rounded-lg transition-colors disabled:opacity-50 ${
                    followStatus.is_following
                      ? 'text-zinc-400 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700'
                      : 'text-white bg-purple-700 hover:bg-purple-800'
                  }`}
                >
                  {followLoading
                    ? '...'
                    : followStatus.is_following
                    ? 'Unfollow'
                    : followStatus.follows_you
                    ? 'Follow back'
                    : 'Follow'}
                </button>
              </div>
            )}

            {currentUser && isOwnProfile && (
              <div className="mt-4">
                <Link
                  to="/profile"
                  className="px-4 py-2 text-sm text-white bg-zinc-700 rounded-lg hover:bg-zinc-600 transition-colors"
                >
                  Edit Profile
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-5xl mx-auto px-6 flex gap-1 overflow-x-auto">
          {['catalog', 'reviews', 'guides', 'playlists'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-3 text-sm font-medium capitalize transition-colors border-b-2 shrink-0 ${
                activeTab === tab
                  ? 'border-purple-500 text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="max-w-5xl mx-auto px-6 py-8">

        {/* Catalog tab */}
        {activeTab === 'catalog' && (
          <div className="space-y-8">
            {Object.entries(STATUS_LABELS).map(([status, label]) => {
              const entries = catalogByStatus[status]
              if (!entries?.length) return null
              return (
                <div key={status}>
                  <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">
                    {label} ({entries.length})
                  </h3>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3">
                    {entries.map(entry => (
                      <Link key={entry.id} to={`/games/${entry.igdb_id}`}>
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
                    ))}
                  </div>
                </div>
              )
            })}
            {catalog.length === 0 && (
              <p className="text-zinc-500 text-sm">No games in catalog yet.</p>
            )}
          </div>
        )}

        {/* Reviews tab */}
        {activeTab === 'reviews' && (
          <div className="space-y-4">
            {reviews.length === 0 ? (
              <p className="text-zinc-500 text-sm">No reviews yet.</p>
            ) : (
              reviews.map(review => (
                <div
                  key={review.id}
                  className="bg-[#1a1025] rounded-xl p-5 border border-purple-900/30"
                >
                  <div className="flex items-center justify-between mb-2">
                    <Link
                      to={`/games/${review.igdb_id}`}
                      className="text-[#B68EDA] font-medium hover:underline"
                    >
                      {review.title || `Game #${review.igdb_id}`}
                    </Link>
                    {review.rating && (
                      <span className="text-white font-bold">
                        {review.rating}
                        <span className="text-zinc-500 text-sm">/10</span>
                      </span>
                    )}
                  </div>
                  {review.body && (
                    <p className="text-zinc-300 text-sm leading-relaxed">
                      {review.body}
                    </p>
                  )}
                  <p className="text-zinc-600 text-xs mt-2">
                    {new Date(review.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {/* Guides tab */}
        {activeTab === 'guides' && (
          <div className="space-y-3">
            {guides.length === 0 ? (
              <p className="text-zinc-500 text-sm">No guides yet.</p>
            ) : (
              guides.map(guide => (
                <div
                  key={guide.id}
                  className="bg-[#1a1025] rounded-xl border border-purple-900/30 hover:border-purple-900/50 transition-colors overflow-hidden"
                >
                  <div className="flex items-start gap-4 p-4">
                    {guide.game_cover_url && (
                      <img
                        src={guide.game_cover_url}
                        alt={guide.game_title}
                        className="w-10 h-14 object-cover rounded-lg shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <Link
                        to={`/games/${guide.igdb_id}`}
                        className="text-zinc-500 text-xs hover:text-zinc-400 transition-colors"
                      >
                        {guide.game_title}
                      </Link>
                      <Link
                        to={`/guides/${guide.id}`}
                        className="block text-white font-medium hover:text-[#B68EDA] transition-colors truncate mt-0.5"
                      >
                        {guide.title}
                      </Link>
                      {guide.summary && (
                        <p className="text-zinc-500 text-sm mt-1 line-clamp-2">
                          {guide.summary}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-2 text-xs text-zinc-600">
                        <span>
                          {new Date(guide.created_at).toLocaleDateString()}
                        </span>
                        <span>{guide.view_count || 0} views</span>
                        <span>♥ {guide.like_count || 0}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Playlists tab */}
        {activeTab === 'playlists' && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {playlists.length === 0 ? (
              <p className="text-zinc-500 text-sm col-span-3">No playlists yet.</p>
            ) : (
              playlists.map(playlist => (
                <Link
                  key={playlist.id}
                  to={`/playlists/${playlist.id}`}
                  className="bg-[#1a1025] rounded-xl p-5 border border-purple-900/30 hover:border-purple-500/50 transition-colors"
                >
                  <h4 className="text-white font-medium">{playlist.title}</h4>
                  {playlist.description && (
                    <p className="text-zinc-500 text-sm mt-1 line-clamp-2">
                      {playlist.description}
                    </p>
                  )}
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default UserProfile