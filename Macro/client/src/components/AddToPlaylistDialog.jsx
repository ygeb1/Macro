import { useEffect, useState } from 'react'
import { addGameToPlaylist, getPlaylists } from '../api'
import Dialog from './Dialog'
import NewPlaylistDialog from './NewPlaylistDialog'

function AddToPlaylistDialog({ userId, game, onClose }) {
  const [playlists, setPlaylists] = useState(null)
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    getPlaylists(userId, game.igdb_id)
      .then(setPlaylists)
      .catch(() => setFailed(true))
  }, [userId, game.igdb_id])

  async function handleAdd(playlistId) {
    setFailed(false)
    try {
      await addGameToPlaylist(playlistId, game.igdb_id, game.title, game.cover_url)
    } catch (err) {
      // 409 means it was already there
      if (err.status !== 409) return setFailed(true)
    }
    setPlaylists(prev => prev.map(p => (p.id === playlistId ? { ...p, has_game: true } : p)))
  }

  async function handleCreated(playlist) {
    setPlaylists(prev => [playlist, ...(prev || [])])
    setCreating(false)
    await handleAdd(playlist.id)
  }

  if (creating) {
    return <NewPlaylistDialog onCreated={handleCreated} onClose={() => setCreating(false)} />
  }

  return (
    <Dialog title="Add to playlist" onClose={onClose}>
      {playlists?.length > 0 && (
        <ul className="space-y-2 mb-4 max-h-64 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent]">
          {playlists.map(p => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => handleAdd(p.id)}
                disabled={p.has_game}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left rounded-lg border transition-colors ${
                  p.has_game
                    ? 'border-purple-500/50 bg-purple-900/30 text-white'
                    : 'border-transparent bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer'
                }`}
              >
                <span className="flex-1 min-w-0 truncate">{p.title}</span>
                {p.visibility === 'private' && <span className="text-xs text-yellow-500">Private</span>}
                <span className={`text-xs ${p.has_game ? 'text-purple-300' : 'text-zinc-500'}`}>
                  {p.has_game ? '✓ Added' : 'Add'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {playlists?.length === 0 && <p className="mb-4 text-sm text-zinc-500">No playlists yet.</p>}
      {!playlists && !failed && <p className="mb-4 text-sm text-zinc-500">Loading...</p>}
      {failed && <p role="alert" className="mb-4 text-sm text-red-400">That didn&apos;t work. Please try again.</p>}
      <div className="flex justify-between gap-2">
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="px-4 py-2 text-sm bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors cursor-pointer"
        >
          New playlist
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm text-zinc-300 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </Dialog>
  )
}

export default AddToPlaylistDialog
