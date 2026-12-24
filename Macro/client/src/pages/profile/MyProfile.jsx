import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { heroImg, } from '../../assets/assets.js'
import {
  getMe,
  updateMe,
  getUserCatalog,
  getUserReviews,
  getPlaylists,
  getUserFollows,
  getFollowRequests,
  acceptFollowRequest,
  declineFollowRequest,
  removeFollower,
  updateReview,
  deleteReview,
  getMyGuides,
  deleteGuide,
} from '../../api'
import { logout } from '../../auth'
import {Button} from "@material-tailwind/react";
import PlaylistCard from '../../components/PlaylistCard'
import NewPlaylistDialog from '../../components/NewPlaylistDialog'
import GenreGraph from '../../components/genregraph/GenreGraph'
import Avatar from '../../components/Avatar'
import AvatarUpload from '../../components/AvatarUpload'
import UserList from '../../components/UserList'
import LockIcon from '../../components/LockIcon'
import CatalogCover from '../../components/CatalogCover'
import CatalogDialog from '../../components/CatalogDialog'
import FollowedTags from '../../components/FollowedTags'
import ReviewForm from '../../components/ReviewForm'
import { useMessages } from '../../components/messagesContext'


const STATUS_LABELS = {
  playing: 'Playing',
  completed: 'Completed',
  dropped: 'Dropped',
  want_to_play: 'Want to Play',
}

const EMPTY_PEOPLE = {
  friends: "No friends yet. Follow someone and if they follow you back you'll be friends.",
  followers: 'No followers yet.',
  following: 'Not following anyone yet.',
}

const VISIBILITY_STYLES = {
  public: 'bg-green-900/20 text-green-400 border-green-900/40',
  draft: 'bg-zinc-800 text-zinc-500 border-zinc-700',
  private: 'bg-yellow-900/20 text-yellow-500 border-yellow-900/40',
}

const TABS = ['catalog', 'reviews', 'guides', 'playlists', 'friends', 'followers', 'following']

const SMALL_BUTTON = 'flex-1 px-3 py-1.5 text-xs rounded-lg transition-colors cursor-pointer'

function MyProfile({ onProfileUpdate }) {
  const nav = useNavigate();
  const [searchParams] = useSearchParams()
  const { confirm, showMessage, showError } = useMessages()
  const [profile, setProfile] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [reviews, setReviews] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [follows, setFollows] = useState({ followers: [], following: [] })
  const [requests, setRequests] = useState([])
  const [guides, setGuides] = useState([])
  const [activeTab, setActiveTab] = useState(TABS.find(tab => tab === searchParams.get('tab')) || 'catalog')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [uploading, setUploading] = useState(false)
  const [creatingPlaylist, setCreatingPlaylist] = useState(false)
  const [editingEntry, setEditingEntry] = useState(null)

  // Edit form state
  const [editing, setEditing] = useState(false)
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editStatus, setEditStatus] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    async function load() {
      try {
        const me = await getMe()
        setProfile(me)

        const [catalogData, reviewsData, playlistsData, followsData, guidesData, requestsData] =
          await Promise.all([
            getUserCatalog(me.id),
            getUserReviews(me.id),
            getPlaylists(me.id),
            getUserFollows(me.id),
            getMyGuides(),
            getFollowRequests(),
          ])

        setCatalog(catalogData)
        setReviews(reviewsData)
        setPlaylists(playlistsData)
        setFollows(followsData)
        setGuides(guidesData)
        setRequests(requestsData)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  function startEditing() {
    setEditDisplayName(profile.display_name || '')
    setEditBio(profile.bio || '')
    setEditStatus(profile.status || '')
    setEditAvatarUrl(profile.avatar_url || '')
    setSaveError('')
    setEditing(true)
  }

  async function handleLogout() {
    await logout()
    nav('/login')
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaveError('')
    setSaving(true)
    try {
      await updateMe({
        displayName: editDisplayName,
        bio: editBio,
        status: editStatus,
        avatarUrl: editAvatarUrl,
      })
      const updated = await getMe()
      setProfile(updated)
      if (onProfileUpdate) onProfileUpdate(updated)
      setEditing(false)
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handlePlaylistCreated() {
    setPlaylists(await getPlaylists(profile.id))
    setCreatingPlaylist(false)
  }

  async function handleEditReview(id, rating, body) {
    await updateReview(id, rating, body)
    setReviews(prev => prev.map(r => (r.id === id ? { ...r, rating, body } : r)))
  }

  async function handleDeleteReview(id) {
    const confirmed = await confirm({
      title: 'Delete your review?',
      text: "Its likes and replies will be deleted too. This can't be undone.",
      button: 'Delete',
    })
    if (!confirmed) return
    try {
      await deleteReview(id)
      setReviews(prev => prev.filter(r => r.id !== id))
      showMessage('Review deleted')
    } catch {
      showError("Your review wasn't deleted. Please try again.")
    }
  }

  async function handleRequest(person, accept) {
    try {
      await (accept ? acceptFollowRequest(person.id) : declineFollowRequest(person.id))
      setRequests(prev => prev.filter(r => r.id !== person.id))
      if (accept) setFollows(await getUserFollows(profile.id))
    } catch {
      showError("That didn't work. Please try again.")
    }
  }

  async function handleRemoveFollower(person) {
    const confirmed = await confirm({
      title: `Remove @${person.username}?`,
      text: profile.is_private
        ? "They won't be able to see your posts, and need to ask to follow you again."
        : 'They can follow you again while your account is public.',
      button: 'Remove',
    })
    if (!confirmed) return
    try {
      await removeFollower(person.id)
      setFollows(await getUserFollows(profile.id))
    } catch {
      showError("That didn't work. Please try again.")
    }
  }

  async function handleDeleteGuide(guideId) {
    if (!(await confirm({ title: 'Delete this guide?', text: "This can't be undone.", button: 'Delete' }))) return
    try {
      await deleteGuide(guideId)
      setGuides(prev => prev.filter(g => g.id !== guideId))
      showMessage('Guide deleted')
    } catch {
      showError("The guide wasn't deleted. Please try again.")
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

  const { followers, following } = follows
  const friends = following.filter(person => person.is_mutual)
  const people = { friends, followers, following }

  const publishedGuides = guides.filter(g => g.visibility === 'public')
  const draftGuides = guides.filter(g => g.visibility === 'draft')
  const privateGuides = guides.filter(g => g.visibility === 'private')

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
            {editing ? (
              <label htmlFor="avatar-file" className={`relative block rounded-full overflow-hidden ring-2 ring-purple-500 group ${uploading ? '' : 'cursor-pointer'}`}>
                <Avatar url={editAvatarUrl} username={profile.username} className="w-24 h-24 text-3xl" />
                <span className={`absolute inset-0 flex items-center justify-center text-xs text-white bg-black/60 transition-opacity ${uploading ? '' : 'opacity-0 group-hover:opacity-100'}`}>
                  {uploading ? 'Uploading...' : 'Change'}
                </span>
              </label>
            ) : (
              <Avatar url={profile.avatar_url} username={profile.username} className="w-24 h-24 text-3xl ring-2 ring-purple-500" />
            )}
          </div>

          {/* Info or edit form */}
          <div className="flex-1 min-w-0">
            {editing ? (
              <form onSubmit={handleSave} className="space-y-3 max-w-md">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Display Name</label>
                  <input
                    value={editDisplayName}
                    onChange={e => setEditDisplayName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Bio</label>
                  <textarea
                    value={editBio}
                    onChange={e => setEditBio(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Status</label>
                  <input
                    value={editStatus}
                    onChange={e => setEditStatus(e.target.value)}
                    placeholder="What are you playing?"
                    className="w-full px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
                <AvatarUpload
                  inputId="avatar-file"
                  currentUrl={profile.avatar_url || ''}
                  onChange={setEditAvatarUrl}
                  uploading={uploading}
                  setUploading={setUploading}
                />
                {saveError && (
                  <p className="text-red-400 text-sm">{saveError}</p>
                )}
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 disabled:opacity-50 transition-colors"
                  >
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2 text-sm text-zinc-400 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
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
                </div>

                {profile.bio && (
                  <p className="text-zinc-400 mt-2 text-sm max-w-lg">{profile.bio}</p>
                )}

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
                    <span className="text-white font-bold">{publishedGuides.length}</span>
                    <span className="text-zinc-500 ml-1">guides</span>
                  </div>
                  <div>
                    <span className="text-white font-bold">{playlists.length}</span>
                    <span className="text-zinc-500 ml-1">playlists</span>
                  </div>
                  {Object.entries(people).map(([tab, list]) => (
                    <button key={tab} onClick={() => setActiveTab(tab)} className="group cursor-pointer">
                      <span className="text-white font-bold">{list.length}</span>
                      <span className="text-zinc-500 group-hover:text-[#B68EDA] transition-colors ml-1">{tab}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Edit, settings and logout buttons */}
          {!editing && (
            <div className="w-full sm:w-auto shrink-0 flex sm:flex-col gap-2">
              <button
                onClick={startEditing}
                className="flex-auto sm:flex-none px-3 sm:px-4 py-2 text-sm whitespace-nowrap text-white bg-zinc-700 rounded-lg hover:bg-zinc-600 transition-colors cursor-pointer"
              >
                Edit Profile
              </button>
              <Link
                to="/settings"
                className="flex-auto sm:flex-none px-3 sm:px-4 py-2 text-sm whitespace-nowrap text-center text-zinc-400 border border-zinc-700 rounded-lg hover:text-white hover:border-zinc-500 transition-colors"
              >
                Settings
              </Link>
              <button
                onClick={handleLogout}
                className="flex-auto sm:flex-none px-3 sm:px-4 py-2 text-sm whitespace-nowrap text-zinc-400 border border-zinc-700 rounded-lg hover:text-red-400 hover:border-red-900/60 hover:bg-red-900/10 transition-colors cursor-pointer"
              >
                Log out
              </button>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="lg:col-start-2 flex gap-1 overflow-x-auto">
          {TABS.map(tab => (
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
              {tab === 'followers' && requests.length > 0 && (
                <span className="ml-1.5 text-xs bg-purple-700 text-white px-1.5 py-0.5 rounded-full normal-case">
                  {requests.length} new
                </span>
              )}
              {tab === 'guides' && draftGuides.length > 0 && (
                <span className="ml-1.5 text-xs bg-zinc-700 text-zinc-400 px-1.5 py-0.5 rounded-full">
                  {draftGuides.length} draft{draftGuides.length !== 1 ? 's' : ''}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content and genre graph */}
      <div className="profile-grid py-8">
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
                    {entries.map(entry => <CatalogCover key={entry.id} entry={entry} onEdit={setEditingEntry} />)}
                  </div>
                </div>
              )
            })}
            {catalog.length === 0 && (
              <p className="text-zinc-500 text-sm">
                No games in your catalog yet. Browse games to add some.
              </p>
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
                <MyReview key={review.id} review={review} onEdit={handleEditReview} onDelete={handleDeleteReview} />
              ))
            )}
          </div>
        )}

        {/* Guides tab */}
        {activeTab === 'guides' && (
          <div className="space-y-6">

            {/* New guide button */}
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">
                Your Guides ({guides.length})
              </h3>
              <Link
                to="/guides/new"
                className="px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors"
              >
               New Guide
              </Link>
            </div>

            {/* Drafts section */}
            {draftGuides.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
                  Drafts ({draftGuides.length})
                </h4>
                <div className="space-y-3">
                  {draftGuides.map(guide => (
                    <GuideCard
                      key={guide.id}
                      guide={guide}
                      isOwner
                      onDelete={handleDeleteGuide}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Published section */}
            {publishedGuides.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
                  Published ({publishedGuides.length})
                </h4>
                <div className="space-y-3">
                  {publishedGuides.map(guide => (
                    <GuideCard
                      key={guide.id}
                      guide={guide}
                      isOwner
                      onDelete={handleDeleteGuide}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Private section */}
            {privateGuides.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
                  Private ({privateGuides.length})
                </h4>
                <div className="space-y-3">
                  {privateGuides.map(guide => (
                    <GuideCard
                      key={guide.id}
                      guide={guide}
                      isOwner
                      onDelete={handleDeleteGuide}
                    />
                  ))}
                </div>
              </div>
            )}

            {guides.length === 0 && (
              <div className="text-center py-12">
                <p className="text-zinc-500 text-sm mb-4">
                  You haven't written any guides yet.
                </p>
                <Link
                  to="/guides/new"
                  className="px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors"
                >
                  Write your first guide
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Playlists tab */}
        {activeTab === 'playlists' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">
                Your Playlists ({playlists.length})
              </h3>
              <button
                onClick={() => setCreatingPlaylist(true)}
                className="px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors cursor-pointer"
              >
                New Playlist
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {playlists.length === 0 ? (
                <p className="text-zinc-500 text-sm col-span-full">No playlists yet.</p>
              ) : (
                playlists.map(playlist => (
                  <PlaylistCard key={playlist.id} playlist={playlist} />
                ))
              )}
            </div>
            {creatingPlaylist && (
              <NewPlaylistDialog onCreated={handlePlaylistCreated} onClose={() => setCreatingPlaylist(false)} />
            )}
          </div>
        )}

        {/* Friends, followers and following tabs */}
        {people[activeTab] && (
          <div className="space-y-6">
            {activeTab === 'followers' && requests.length > 0 && (
              <div className="pb-6 space-y-4 border-b border-purple-900/30">
                <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">
                  Follow requests ({requests.length})
                </h3>
                <UserList
                  users={requests}
                  renderActions={person => (
                    <>
                      <button type="button" onClick={() => handleRequest(person, true)} className={`${SMALL_BUTTON} text-white bg-purple-700 hover:bg-purple-800`}>
                        Accept
                      </button>
                      <button type="button" onClick={() => handleRequest(person, false)} className={`${SMALL_BUTTON} text-zinc-300 bg-zinc-800 hover:bg-zinc-700`}>
                        Decline
                      </button>
                    </>
                  )}
                />
              </div>
            )}
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">
                {activeTab} ({people[activeTab].length})
              </h3>
              <Link
                to="/search?tab=people"
                className="px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors"
              >
                Find people
              </Link>
            </div>
            <UserList
              users={people[activeTab]}
              emptyText={EMPTY_PEOPLE[activeTab]}
              renderActions={activeTab === 'followers' ? person => (
                <button type="button" onClick={() => handleRemoveFollower(person)} className={`${SMALL_BUTTON} text-zinc-400 bg-zinc-800 hover:text-red-400 hover:bg-red-900/20`}>
                  Remove follower
                </button>
              ) : undefined}
            />
            {activeTab === 'following' && (
              <div className="pt-4 border-t border-purple-900/30">
                <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">Your Feed</h3>
                <p className="mt-1 mb-6 text-sm text-zinc-500">
                  Your Feed shows posts about games that match these.
                </p>
                <FollowedTags />
              </div>
            )}
          </div>
        )}
        {editingEntry && (
          <CatalogDialog
            entry={editingEntry}
            onSaved={saved => {
              setCatalog(prev => prev.map(e => (e.id === saved.id ? saved : e)))
              setEditingEntry(null)
            }}
            onRemoved={removed => {
              setCatalog(prev => prev.filter(e => e.id !== removed.id))
              setEditingEntry(null)
            }}
            onClose={() => setEditingEntry(null)}
          />
        )}
      </div>
    </div>
  )
}

function MyReview({ review, onEdit, onDelete }) {
  const [editing, setEditing] = useState(false)

  return (
    <div className="bg-[#1a1025] rounded-xl p-5 border border-purple-900/30">
      <div className="flex items-center justify-between mb-2">
        <Link
          to={`/games/${review.igdb_id}`}
          className="text-[#B68EDA] font-medium hover:underline"
        >
          {review.title || `Game #${review.igdb_id}`}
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
          <div className="flex items-center gap-4 mt-2 text-xs text-zinc-600">
            <span className="mr-auto">{new Date(review.created_at).toLocaleDateString()}</span>
            <button type="button" onClick={() => setEditing(true)} className="hover:text-[#B68EDA] transition-colors cursor-pointer">
              Edit
            </button>
            <button type="button" onClick={() => onDelete(review.id)} className="hover:text-red-400 transition-colors cursor-pointer">
              Delete
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// Guide card component 
function GuideCard({ guide, isOwner, onDelete }) {
  return (
    <div className="bg-[#1a1025] rounded-xl border border-purple-900/30 hover:border-purple-900/50 transition-colors overflow-hidden">
      <div className="flex items-start gap-4 p-4">

        {/* Game cover */}
        {guide.game_cover_url && (
          <img
            src={guide.game_cover_url}
            alt={guide.game_title}
            className="w-10 h-14 object-cover rounded-lg shrink-0"
          />
        )}

        {/* Guide info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                to={`/games/${guide.igdb_id}`}
                className="text-zinc-500 text-xs hover:text-zinc-400 transition-colors"
              >
                {guide.game_title}
              </Link>
              <Link
                to={guide.visibility === 'draft'
                  ? `/guides/${guide.id}/edit`
                  : `/guides/${guide.id}`
                }
                className="block text-white font-medium hover:text-[#B68EDA] transition-colors truncate mt-0.5"
              >
                {guide.title}
              </Link>
            </div>

            {/* Visibility badge */}
            <span className={`text-xs px-2 py-0.5 rounded-full border shrink-0 capitalize ${
              VISIBILITY_STYLES[guide.visibility] || VISIBILITY_STYLES.draft
            }`}>
              {guide.visibility}
            </span>
          </div>

          {guide.summary && (
            <p className="text-zinc-500 text-sm mt-1 line-clamp-2">
              {guide.summary}
            </p>
          )}

          {/* Stats and actions */}
          <div className="flex items-center gap-4 mt-3">
            <span className="text-zinc-600 text-xs">
              {new Date(guide.updated_at || guide.created_at).toLocaleDateString()}
            </span>
            {guide.visibility === 'public' && (
              <>
                <span className="text-zinc-600 text-xs">
                  {guide.view_count || 0} views
                </span>
                <span className="text-zinc-600 text-xs">
                  ♥ {guide.like_count || 0}
                </span>
              </>
            )}

            {isOwner && (
              <div className="flex items-center gap-2 ml-auto">
                <Link
                  to={`/guides/${guide.id}/edit`}
                  className="text-xs text-zinc-500 hover:text-[#B68EDA] transition-colors"
                >
                  Edit
                </Link>
                {guide.visibility !== 'public' && (
                  <span className="text-zinc-700">·</span>
                )}
                <button
                  onClick={() => onDelete(guide.id)}
                  className="text-xs text-zinc-600 hover:text-red-400 transition-colors"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default MyProfile