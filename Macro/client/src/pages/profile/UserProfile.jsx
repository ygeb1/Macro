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
  getUserFollows,
  getGuides,
} from '../../api'
import {Button} from "@material-tailwind/react";
import PlaylistCard from '../../components/PlaylistCard'
import { useLogin } from '../../components/useLogin'
import { useMessages } from '../../components/messagesContext'
import CatalogCover from '../../components/CatalogCover'
import NotFound from '../../components/NotFound'
import LockIcon from '../../components/LockIcon'
import GenreGraph from '../../components/genregraph/GenreGraph'
import UserList from '../../components/UserList'


const STATUS_LABELS = {
  playing: 'Playing',
  completed: 'Completed',
  dropped: 'Dropped',
  want_to_play: 'Want to Play',
}

const EMPTY_PEOPLE = {
  followers: 'No followers yet.',
  following: 'Not following anyone yet.',
}

function UserProfile({ id, user: currentUser, sqlUser }) {
  const nav = useNavigate();
  const { goToLogin } = useLogin()
  const { confirm, showError } = useMessages()
  const [profile, setProfile] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [reviews, setReviews] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [guides, setGuides] = useState([])
  const [follows, setFollows] = useState({ followers: [], following: [] })
  const [followStatus, setFollowStatus] = useState({
    is_following: false,
    follows_you: false,
    is_mutual: false,
    is_requested: false,
  })
  const [activeTab, setActiveTab] = useState('catalog')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [followLoading, setFollowLoading] = useState(false)
  // Changing this loads the profile again
  const [visit, setVisit] = useState(0)

  const isOwnProfile = sqlUser?.id === id.toUpperCase()

  useEffect(() => {
    async function load() {
      try {
        const [profileData, status] = await Promise.all([
          getUser(id),
          currentUser && getFollowStatus(id),
        ])
        setProfile(profileData)
        if (status) setFollowStatus(status)
        if (!profileData.can_see) return

        const [catalogData, reviewsData, playlistsData, guidesData, followsData] =
          await Promise.all([
            getUserCatalog(id),
            getUserReviews(id),
            getPlaylists(id),
            getGuides({ userId: id }),
            getUserFollows(id),
          ])
        setCatalog(catalogData)
        setReviews(reviewsData)
        setPlaylists(playlistsData)
        setGuides(guidesData)
        setFollows(followsData)
      } catch (err) {
        setError(err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, currentUser, visit])

  async function handleFollowToggle() {
    if (!currentUser) return goToLogin()
    if (followLoading) return
    const { is_following, is_requested } = followStatus
    if (is_following && profile.is_private && !(await confirm({
      title: `Unfollow @${profile.username}?`,
      text: 'This account is private. You need their approval to follow them again.',
      button: 'Unfollow',
    }))) return
    setFollowLoading(true)
    try {
      if (is_following || is_requested) await unfollowUser(id)
      else await followUser(id)
      if (profile.is_private) {
        setVisit(prev => prev + 1)
      } else {
        const [status, people] = await Promise.all([getFollowStatus(id), getUserFollows(id)])
        setFollowStatus(status)
        setFollows(people)
      }
    } catch {
      showError("That didn't work. Please try again.")
    } finally {
      setFollowLoading(false)
    }
  }

  if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
      Loading...
    </div>
  )

  if (error?.status === 404) return (
    <NotFound title="Account not found" text="This account doesn't exist or was deleted." user={currentUser} sqlUser={sqlUser} />
  )

  if (error) return (
    <div className="flex justify-center items-center min-h-screen text-red-400">
      Error: {error.message}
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
      <div className="profile-grid bg-[#160f20] border-b border-purple-900/30">
        <div className="-ml-2 pt-6 lg:pt-8 lg:row-span-2 drop-shadow-[0_0_2px_#B68EDA]">
          <Button className="cursor-pointer" onClick={() => nav('/dashboard')}><img className="w-43.75" src={heroImg} /></Button>
        </div>

        <div className="py-8 flex flex-wrap sm:flex-nowrap items-start gap-6">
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
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-4 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-white wrap-anywhere">
                {profile.display_name || profile.username}
              </h1>
              <span className="flex items-center gap-1.5 text-zinc-500 text-sm">
                @{profile.username}
                {profile.is_private && <LockIcon />}
              </span>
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
            {profile.can_see && <div className="flex gap-6 mt-4 text-sm flex-wrap">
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
              {Object.entries(follows).map(([tab, list]) => (
                <button key={tab} onClick={() => setActiveTab(tab)} className="group cursor-pointer">
                  <span className="text-white font-bold">{list.length}</span>
                  <span className="text-zinc-500 group-hover:text-[#B68EDA] transition-colors ml-1">{tab}</span>
                </button>
              ))}
            </div>}
          </div>

          {/* Edit or follow button */}
          <div className="w-full pl-30 -mt-2 sm:w-auto sm:pl-0 sm:mt-0 shrink-0">
            {isOwnProfile ? (
              <Link
                to="/profile"
                className="inline-block px-4 py-2 text-sm text-white bg-zinc-700 rounded-lg hover:bg-zinc-600 transition-colors"
              >
                Edit Profile
              </Link>
            ) : (
              <button
                onClick={handleFollowToggle}
                disabled={followLoading}
                className={`px-4 py-2 text-sm rounded-lg transition-colors disabled:opacity-50 ${
                  followStatus.is_following || followStatus.is_requested
                    ? 'text-zinc-400 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700'
                    : 'text-white bg-purple-700 hover:bg-purple-800'
                }`}
              >
                {followLoading
                  ? '...'
                  : followStatus.is_following
                  ? 'Unfollow'
                  : followStatus.is_requested
                  ? 'Cancel request'
                  : profile.is_private
                  ? 'Request to follow'
                  : followStatus.follows_you
                  ? 'Follow back'
                  : 'Follow'}
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        {profile.can_see && <div className="lg:col-start-2 flex gap-1 overflow-x-auto">
          {['catalog', 'reviews', 'guides', 'playlists', ...Object.keys(follows)].map(tab => (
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
        </div>}
      </div>

      {!profile.can_see && (
        <div className="px-6 py-20 text-center">
          <LockIcon className="w-10 h-10 mx-auto text-[#B68EDA]" />
          <h2 className="mt-4 text-lg font-bold">This account is private</h2>
          <p className="mt-2 text-sm text-zinc-400">
            {followStatus.is_requested
              ? `@${profile.username} hasn't answered your request yet.`
              : `Only approved followers can see @${profile.username}'s catalog, reviews, guides and playlists.`}
          </p>
        </div>
      )}

      {/* Tab content and genre graph */}
      {profile.can_see && <div className="profile-grid py-8">
        <div>
          {activeTab === 'catalog' && (
            <div className="max-w-sm mx-auto mb-8 lg:ml-0">
              <GenreGraph key={profile.id} userId={profile.id} gameCount={catalog.length} />
            </div>
          )}
        </div>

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
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                    {entries.map(entry => <CatalogCover key={entry.id} entry={entry} />)}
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
              <PlaylistCard key={playlist.id} playlist={playlist} />
            ))
          )}
        </div>
        )}

        {/* Followers and following tabs */}
        {follows[activeTab] && (
          <UserList users={follows[activeTab]} emptyText={EMPTY_PEOPLE[activeTab]} />
        )}
      </div>}
    </div>
  )
}

// Starts fresh for each person
function UserProfilePage(props) {
  const { id } = useParams()
  return <UserProfile key={id} id={id} {...props} />
}

export default UserProfilePage