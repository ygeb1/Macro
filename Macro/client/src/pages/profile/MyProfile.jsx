import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { heroImg, } from '../../assets/assets.js'
import {
  getMe,
  updateMe,
  getUserCatalog,
  getUserReviews,
  getPlaylists,
  getFollows,
  removeCatalogEntry,
  getMyGuides,
  deleteGuide,
  uploadImage
} from '../../api'
import {Button} from "@material-tailwind/react";
import PlaylistCard from '../../components/PlaylistCard'
import GenreGraph from '../../components/genregraph/GenreGraph'


const STATUS_LABELS = {
  playing: 'Playing',
  completed: 'Completed',
  dropped: 'Dropped',
  want_to_play: 'Want to Play',
}

const VISIBILITY_STYLES = {
  public: 'bg-green-900/20 text-green-400 border-green-900/40',
  draft: 'bg-zinc-800 text-zinc-500 border-zinc-700',
  private: 'bg-yellow-900/20 text-yellow-500 border-yellow-900/40',
}

function MyProfile({ onProfileUpdate }) {
  const nav = useNavigate();
  const [profile, setProfile] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [reviews, setReviews] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [friends, setFriends] = useState([])
  const [following, setFollowing] = useState([])
  const [guides, setGuides] = useState([])
  const [activeTab, setActiveTab] = useState('catalog')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fileInputRef = useRef(null)
  const [uploading, setUploading] = useState(false)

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
        setEditDisplayName(me.display_name || '')
        setEditBio(me.bio || '')
        setEditStatus(me.status || '')
        setEditAvatarUrl(me.avatar_url || '')

        const [catalogData, reviewsData, playlistsData, followsData, guidesData] =
          await Promise.all([
            getUserCatalog(me.id),
            getUserReviews(me.id),
            getPlaylists(me.id),
            getFollows(),
            getMyGuides(),
          ])

        setCatalog(catalogData)
        setReviews(reviewsData)
        setPlaylists(playlistsData)
        setFriends(followsData.users?.filter(u => u.is_mutual) || [])
        setFollowing(followsData.users?.filter(u => !u.is_mutual) || [])
        setGuides(guidesData)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  async function handleAvatarUpload(e) {
    const file = e.target.files[0]
    if (!file) return

    if (file.size > 5 * 1024 * 1024) { // 5MB limit for avatars
      setSaveError('Avatar must be under 5MB')
      return
    }

    setUploading(true)
    setSaveError('')
    try {
      // We pass 'avatar' as the purpose so it goes to the /avatars prefix
      const finalUrl = await uploadImage(file, 'avatar')
      setEditAvatarUrl(finalUrl)
    } catch (err) {
      setSaveError('Upload failed: ' + err.message)
    } finally {
      setUploading(false)
      e.target.value = '' // Reset input
    }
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

  async function handleRemoveFromCatalog(igdbId) {
    if (!confirm('Remove this game from your catalog?')) return
    try {
      await removeCatalogEntry(igdbId)
      setCatalog(prev => prev.filter(e => e.igdb_id !== igdbId))
    } catch (err) {
      alert(err.message)
    }
  }

  async function handleDeleteGuide(guideId) {
    if (!confirm('Delete this guide? This cannot be undone.')) return
    try {
      await deleteGuide(guideId)
      setGuides(prev => prev.filter(g => g.id !== guideId))
    } catch (err) {
      alert(err.message)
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

          {/* Info or edit form */}
          <div className="flex-1">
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
                <div>
                <label className="block text-xs text-zinc-400 mb-1">Avatar</label>
                <div className="flex gap-2">
                  <input
                    value={editAvatarUrl}
                    onChange={e => setEditAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
                  />
                  
                  {/* Hidden File Input */}
                  <input 
                    type="file"
                    ref={fileInputRef}
                    onChange={handleAvatarUpload}
                    accept="image/*"
                    className="hidden"
                  />
                  
                  {/* Upload Trigger Button */}
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current.click()}
                    className="px-3 py-2 text-xs bg-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-600 transition-colors disabled:opacity-50"
                  >
                    {uploading ? '...' : 'Upload'}
                  </button>
                </div>
                <p className="text-[10px] text-zinc-500 mt-1">Paste a URL or upload a file</p>
              </div>
                {saveError && (
                  <p className="text-red-400 text-sm">{saveError}</p>
                )}
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={saving}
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
                  <h1 className="text-2xl font-bold text-white">
                    {profile.display_name || profile.username}
                  </h1>
                  <span className="text-zinc-500 text-sm">@{profile.username}</span>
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
                  <div>
                    <span className="text-white font-bold">{friends.length}</span>
                    <span className="text-zinc-500 ml-1">friends</span>
                  </div>
                  <div>
                    <span className="text-white font-bold">{following.length}</span>
                    <span className="text-zinc-500 ml-1">following</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Edit button */}
          {!editing && (
            <div className="w-full pl-30 -mt-2 sm:w-auto sm:pl-0 sm:mt-0 shrink-0">
              <button
                onClick={() => setEditing(true)}
                className="px-4 py-2 text-sm text-white bg-zinc-700 rounded-lg hover:bg-zinc-600 transition-colors"
              >
                Edit Profile
              </button>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="lg:col-start-2 flex gap-1 overflow-x-auto">
          {['catalog', 'reviews', 'guides', 'playlists', 'friends', 'following'].map(tab => (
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
                    {entries.map(entry => (
                      <div key={entry.id} className="relative group">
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
                        <button
                          onClick={() => handleRemoveFromCatalog(entry.igdb_id)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-900/80 text-white rounded-full text-xs hidden group-hover:flex items-center justify-center"
                        >
                          ×
                        </button>
                      </div>
                    ))}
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
                    <p className="text-zinc-300 text-sm leading-relaxed">{review.body}</p>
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

        {/* Friends tab */}
        {activeTab === 'friends' && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {friends.length === 0 ? (
              <p className="text-zinc-500 text-sm col-span-3">
                No friends yet. Follow someone and if they follow you back you'll be friends.
              </p>
            ) : (
              friends.map(friend => (
                <Link
                  key={friend.id}
                  to={`/users/${friend.id}`}
                  className="bg-[#1a1025] rounded-xl p-4 border border-purple-900/30 hover:border-purple-500/50 transition-colors flex items-center gap-3"
                >
                  {friend.avatar_url ? (
                    <img
                      src={friend.avatar_url}
                      className="w-10 h-10 rounded-full object-cover"
                      alt={friend.username}
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-purple-900 flex items-center justify-center text-white font-bold">
                      {friend.username?.[0]?.toUpperCase()}
                    </div>
                  )}
                  <div>
                    <p className="text-white text-sm font-medium">
                      {friend.display_name || friend.username}
                    </p>
                    {friend.status && (
                      <p className="text-zinc-500 text-xs">{friend.status}</p>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {/* Following tab */}
        {activeTab === 'following' && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {following.length === 0 ? (
              <p className="text-zinc-500 text-sm col-span-3">
                Not following anyone yet.
              </p>
            ) : (
              following.map(user => (
                <Link
                  key={user.id}
                  to={`/users/${user.id}`}
                  className="bg-[#1a1025] rounded-xl p-4 border border-purple-900/30 hover:border-purple-500/50 transition-colors flex items-center gap-3"
                >
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      className="w-10 h-10 rounded-full object-cover"
                      alt={user.username}
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-purple-900 flex items-center justify-center text-white font-bold">
                      {user.username?.[0]?.toUpperCase()}
                    </div>
                  )}
                  <div>
                    <p className="text-white text-sm font-medium">
                      {user.display_name || user.username}
                    </p>
                    {user.status && (
                      <p className="text-zinc-500 text-xs">{user.status}</p>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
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