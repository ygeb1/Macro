import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useGameSearch } from '../useSearch'
import SearchIcon from './SearchIcon'

const MIN_LENGTH = 2
const MAX_RESULTS = 6

function HeaderSearch({ className = '', dropdownClassName = 'inset-x-0' }) {
  const nav = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState(null)

  const search = query.trim()
  const canSearch = search.length >= MIN_LENGTH
  const { results: games, resultsFor: gamesFor, message } = useGameSearch(canSearch ? search : '')
  // Keep the last results up while typing more of the same search
  const related = search.startsWith(gamesFor) || gamesFor.startsWith(search)
  const shown = gamesFor && related ? games.slice(0, MAX_RESULTS) : []
  const active = shown.find(game => game.igdb_id === activeId)
  const showDropdown = open && canSearch

  function close() {
    setOpen(false)
    setActiveId(null)
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (showDropdown && active) {
      nav(`/games/${active.igdb_id}`)
      setQuery('')
    } else {
      nav(search ? `/search?q=${encodeURIComponent(search)}` : '/search')
    }
    close()
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') close()
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    setOpen(true)
    // 0 is the text field
    const steps = shown.length + 1
    const current = shown.indexOf(active) + 1
    const next = (current + (e.key === 'ArrowDown' ? 1 : steps - 1)) % steps
    setActiveId(shown[next - 1]?.igdb_id ?? null)
  }

  function handleBlur(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) close()
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      onBlur={handleBlur}
      className={`relative items-center text-[#B68EDA] focus-within:bg-purple-500/10 transition-colors ${className}`}
    >
      <button type="submit" aria-label="Search" className="pl-3 pr-2 py-2.5 hover:text-white cursor-pointer transition-colors">
        <SearchIcon />
      </button>
      <input
        type="text"
        value={query}
        onChange={e => {
          setQuery(e.target.value)
          setActiveId(null)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-label="Search games"
        aria-expanded={showDropdown}
        aria-controls="header-search-results"
        aria-autocomplete="list"
        aria-activedescendant={active ? `header-search-${active.igdb_id}` : undefined}
        placeholder="Search games..."
        autoComplete="off"
        enterKeyHint="search"
        className="w-full min-w-0 py-2.5 pr-3 bg-transparent text-base lg:text-sm xl:text-base text-white placeholder-[#B68EDA]/60 focus:outline-none"
      />

      {showDropdown && (
        // Keeps the field focused while clicking results
        <div
          onMouseDown={e => e.preventDefault()}
          className={`absolute top-full z-30 mt-2 p-2 bg-linear-to-br from-[#1f152e] to-[#160f20] border border-purple-900/40 rounded-xl shadow-lg shadow-black/50 ${dropdownClassName}`}
        >
          {shown.length === 0 && (
            <p role="status" className="p-2 text-sm text-zinc-400 wrap-break-word">{message}</p>
          )}
          <div id="header-search-results" role="listbox" aria-label="Games">
            {shown.map(game => (
              <Link
                key={game.igdb_id}
                id={`header-search-${game.igdb_id}`}
                role="option"
                aria-selected={game === active}
                tabIndex={-1}
                to={`/games/${game.igdb_id}`}
                onClick={() => {
                  setQuery('')
                  close()
                }}
                onMouseMove={() => setActiveId(game.igdb_id)}
                className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${game === active ? 'bg-purple-500/20' : ''}`}
              >
                {game.cover_url ? (
                  <img src={game.cover_url} alt="" className="w-8 h-11 shrink-0 object-cover rounded" />
                ) : (
                  <div className="w-8 h-11 shrink-0 rounded bg-purple-900/20" />
                )}
                <span className="flex-1 min-w-0 line-clamp-2 text-sm text-zinc-200">{game.title}</span>
                {game.release_date && (
                  <span className="shrink-0 text-xs text-zinc-500">
                    {new Date(game.release_date * 1000).getUTCFullYear()}
                  </span>
                )}
              </Link>
            ))}
          </div>
          {shown.length > 0 && (
            <Link
              to={`/search?q=${encodeURIComponent(search)}`}
              tabIndex={-1}
              onClick={close}
              onMouseMove={() => setActiveId(null)}
              className="block mt-1 p-2 border-t border-purple-900/40 text-sm text-center truncate hover:text-white transition-colors"
            >
              See all results for &quot;{search}&quot;
            </Link>
          )}
          <Link
            to={`/search?q=${encodeURIComponent(search)}&tab=people`}
            tabIndex={-1}
            onClick={close}
            onMouseMove={() => setActiveId(null)}
            className="block p-2 border-t border-purple-900/40 text-sm text-center truncate hover:text-white transition-colors"
          >
            Search people for &quot;{search}&quot;
          </Link>
        </div>
      )}
    </form>
  )
}

export default HeaderSearch
