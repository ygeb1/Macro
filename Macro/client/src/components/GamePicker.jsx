import { useState } from 'react'
import { useGameSearch } from './useSearch'

// Games in addedIds can't be picked again
export default function GamePicker({ onSelect, label = 'Game', addedIds = [] }) {
  const [query, setQuery] = useState('')
  const search = query.trim()
  const { results: games, message } = useGameSearch(search)

  return (
    <div className="p-4 bg-[#160f20] rounded-xl border border-purple-900/20">
      <label htmlFor="game-search" className="block text-xs text-zinc-500 mb-1">{label}</label>
      <input
        id="game-search"
        type="text"
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Search for a game..."
        autoComplete="off"
        className="w-full px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
      />

      {search && message && (
        <p role="status" className="mt-3 text-sm text-zinc-500">{message}</p>
      )}

      {search && !message && (
        <ul className="mt-3 max-h-80 overflow-y-auto space-y-1 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent]">
          {games.map(game => (
            <li key={game.igdb_id}>
              <button
                type="button"
                onClick={() => onSelect(game)}
                disabled={addedIds.includes(game.igdb_id)}
                className="w-full flex items-center gap-3 p-2 rounded-lg text-left enabled:hover:bg-purple-500/10 transition-colors"
              >
                {game.cover_url ? (
                  <img src={game.cover_url} alt="" className="w-8 h-11 shrink-0 object-cover rounded" />
                ) : (
                  <div className="w-8 h-11 shrink-0 rounded bg-purple-900/20" />
                )}
                <span className="min-w-0 line-clamp-2 text-sm text-zinc-200">{game.title}</span>
                {game.release_date && (
                  <span className="shrink-0 text-xs text-zinc-500">
                    {new Date(game.release_date * 1000).getUTCFullYear()}
                  </span>
                )}
                {addedIds.includes(game.igdb_id) && (
                  <span className="ml-auto shrink-0 text-xs text-purple-300">✓ Added</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
