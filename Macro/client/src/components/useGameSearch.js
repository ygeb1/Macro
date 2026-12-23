import { useState, useEffect } from 'react'
import { getGames } from '../api'

const SEARCH_DELAY_MS = 300

// Search for games once typing pauses
export default function useGameSearch(search) {
  const [results, setResults] = useState({ search: '', games: [], failed: false })

  useEffect(() => {
    if (!search) return
    let ignore = false
    const timer = setTimeout(async () => {
      try {
        const games = await getGames(search)
        if (!ignore) setResults({ search, games, failed: false })
      } catch (err) {
        console.error(err)
        if (!ignore) setResults({ search, games: [], failed: true })
      }
    }, SEARCH_DELAY_MS)
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [search])

  let message = null
  if (search !== results.search) message = 'Searching...'
  else if (results.failed) message = 'Search failed. Try again.'
  else if (results.games.length === 0) message = `No games found for "${search}"`

  return { games: results.games, gamesFor: results.search, message }
}
