import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { getPlaylist, updatePlaylist, deletePlaylist, addGameToPlaylist, removeGameFromPlaylist, reorderPlaylist } from '../../api'
import { useDragSort } from '../../components/useDragSort'
import GamePicker from '../../components/GamePicker'
import { useMessages } from '../../components/messagesContext'
import { heroImg, } from '../../assets/assets.js'
import {Button} from "@material-tailwind/react";

function PlaylistEditPage({ /*user,*/ sqlUser }) {
  const { id } = useParams()
  const navigate = useNavigate()
    const nav = useNavigate();
  const { showMessage, showError } = useMessages()


  const [playlist, setPlaylist] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState('public')
  const [games, setGames] = useState([])
  const [removingGame, setRemovingGame] = useState(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [orderMessage, setOrderMessage] = useState('')
  const [orderFailed, setOrderFailed] = useState(false)
  // Order changes save one at a time
  const orderSave = useRef(Promise.resolve())
  const { listRef, draggedIndex, startDrag, moveWithKeys, rowStyle } =
    useDragSort(removingGame ? 0 : games.length, handleMove)

  useEffect(() => {
    async function load() {
      try {
        const data = await getPlaylist(id)
        // Redirect if not owner
        if (sqlUser && data.user_id !== sqlUser.id) {
          navigate(`/playlists/${id}`, { replace: true })
          return
        }
        setPlaylist(data)
        setTitle(data.title || '')
        setDescription(data.description || '')
        setVisibility(data.visibility || 'public')
        setGames(data.games || [])
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, sqlUser])

  async function handleSave(e) {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    try {
      await orderSave.current
      await updatePlaylist(id, title.trim(), description.trim() || null, visibility)
      navigate(`/playlists/${id}`)
    } catch {
      showError("Your changes didn't save. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  function handleMove(from, to) {
    const reordered = [...games]
    const [moved] = reordered.splice(from, 1)
    reordered.splice(to, 0, moved)
    setGames(reordered)
    setOrderFailed(false)
    setOrderMessage(`${moved.title || moved.igdb_id} moved to number ${to + 1}`)
    orderSave.current = orderSave.current
      .then(() => reorderPlaylist(id, reordered.map(g => g.id)))
      .then(() => setOrderFailed(false))
      .catch(() => setOrderFailed(true))
  }

  async function handleAddGame(game) {
    try {
      const added = await addGameToPlaylist(id, game.igdb_id, game.title, game.cover_url)
      setGames(prev => [...prev, added])
      showMessage(`Added ${game.title}`)
    } catch (err) {
      showError(err.status === 409 ? 'That game is already in this playlist.' : "That game wasn't added. Please try again.")
    }
  }

  async function handleRemoveGame(gameId) {
    setRemovingGame(gameId)
    try {
      await removeGameFromPlaylist(id, gameId)
      setGames(prev => prev.filter(g => g.id !== gameId))
    } catch {
      showError("That game wasn't removed. Please try again.")
    } finally {
      setRemovingGame(null)
    }
  }

  async function handleDelete() {
    try {
      await deletePlaylist(id)
      navigate('/profile')
    } catch {
      showError("The playlist wasn't deleted. Please try again.")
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

  if (!playlist) return null

  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">

      {/* Header */}
      <div className="bg-[#160f20] border-b border-purple-900/30">
        <div className="max-w-2xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between">
            {/* The logo moves above the title when there is no room beside it */}
            <div className="w-full -ml-6 -mt-2 mb-3 min-[1140px]:absolute min-[1140px]:left-4 min-[1140px]:w-auto min-[1140px]:m-0 flex items-center z-6 drop-shadow-[0_0_2px_#B68EDA]">
                    <Button className="cursor-pointer" onClick={() => nav('/dashboard')}><img className="w-43.75" src={heroImg} /></Button>
                </div>
          <div className="flex items-center gap-3">
            <Link
              to={`/playlists/${id}`}
              className="text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <h1 className="text-xl font-bold text-white">Edit Playlist</h1>
          </div>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="text-sm text-red-500 hover:text-red-400 transition-colors"
          >
            Delete playlist
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-6 py-8 space-y-8">

        {/* Metadata form */}
        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Title</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={100}
              required
              className="w-full bg-[#160f20] border border-purple-900/40 rounded-xl px-4 py-2.5 text-white placeholder-zinc-600 focus:outline-none focus:border-purple-500 transition-colors"
              placeholder="Playlist title"
            />
          </div>

          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full bg-[#160f20] border border-purple-900/40 rounded-xl px-4 py-2.5 text-white placeholder-zinc-600 focus:outline-none focus:border-purple-500 transition-colors resize-none"
              placeholder="Optional description"
            />
          </div>

          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Visibility</label>
            <div className="flex gap-3">
              {['public', 'private'].map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibility(v)}
                  className={`px-4 py-2 rounded-lg border text-sm capitalize transition-colors ${
                    visibility === v
                      ? 'bg-purple-900/30 border-purple-500 text-purple-300'
                      : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-5 py-2 bg-purple-700 hover:bg-purple-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-sm font-medium transition-colors"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <Link
              to={`/playlists/${id}`}
              className="px-5 py-2 border border-zinc-700 hover:border-zinc-500 rounded-xl text-sm text-zinc-400 transition-colors"
            >
              Cancel
            </Link>
          </div>
        </form>

        <GamePicker label="Add games" onSelect={handleAddGame} addedIds={games.map(g => g.igdb_id)} />

        {/* Games list */}
        {games.length > 0 && (
          <div>
            <h2 className="text-sm text-zinc-400">Games ({games.length})</h2>
            {games.length > 1 && (
              <p className="mt-1 text-xs text-zinc-500">Drag games to reorder them.</p>
            )}
            {orderFailed && (
              <p role="alert" className="mt-1 text-sm text-red-400">The new order could not be saved. Move a game to try again.</p>
            )}
            <p role="status" className="sr-only">{orderMessage}</p>
            <div ref={listRef} className="mt-3 space-y-2">
              {games.map((game, i) => (
                <div
                  key={game.id}
                  style={rowStyle(i)}
                  // Touch drags start from the handle so the page can still scroll
                  onPointerDown={e => {
                    if (e.pointerType === 'mouse' && !e.target.closest('button')) startDrag(e, i)
                  }}
                  className={`flex items-center gap-3 sm:gap-4 bg-[#160f20] border rounded-xl p-3 select-none ${
                    draggedIndex === i ? 'border-purple-500 shadow-lg shadow-black/60' : 'border-purple-900/20'
                  } ${games.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
                >
                  {games.length > 1 && (
                    <button
                      type="button"
                      onPointerDown={e => startDrag(e, i)}
                      onKeyDown={e => moveWithKeys(e, i)}
                      aria-label={`Move ${game.title || game.igdb_id}`}
                      title="Drag, or use the up and down arrow keys"
                      className="-m-2 p-2 shrink-0 rounded-lg text-zinc-600 hover:text-[#B68EDA] touch-none cursor-grab active:cursor-grabbing transition-colors"
                    >
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        {[6, 12, 18].map(y => [9, 15].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
                      </svg>
                    </button>
                  )}
                  <span className="text-zinc-700 text-sm w-6 text-center shrink-0">{i + 1}</span>

                  {game.cover_url ? (
                    <img
                      src={game.cover_url}
                      alt={game.title}
                      draggable={false}
                      className="w-10 h-14 object-cover rounded-lg shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-14 bg-purple-900/20 rounded-lg shrink-0 flex items-center justify-center text-zinc-700 text-xs">?</div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium line-clamp-2">{game.title || game.igdb_id}</p>
                  </div>

                  <button
                    onClick={() => handleRemoveGame(game.id)}
                    disabled={removingGame === game.id}
                    className="text-zinc-600 hover:text-red-400 disabled:opacity-40 transition-colors shrink-0 p-1"
                    title="Remove from playlist"
                  >
                    {removingGame === game.id ? (
                      <span className="text-xs">…</span>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <div className="bg-[#160f20] border border-purple-900/40 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <h2 className="text-lg font-bold text-white">Delete playlist?</h2>
            <p className="text-zinc-400 text-sm">
              This will permanently delete <span className="text-white">"{playlist.title}"</span> and remove all its games. This can't be undone.
            </p>
            <div className="flex gap-3 pt-1">
              <button
                onClick={handleDelete}
                className="px-4 py-2 bg-red-700 hover:bg-red-600 rounded-xl text-sm font-medium transition-colors"
              >
                Delete
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 border border-zinc-700 hover:border-zinc-500 rounded-xl text-sm text-zinc-400 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PlaylistEditPage