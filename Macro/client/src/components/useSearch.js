import { useState, useEffect } from 'react'
import { findUsers, getGames } from '../api'

const SEARCH_DELAY_MS = 300

// Searches once typing pauses
function useSearch(search, find, noun) {
  const [found, setFound] = useState({ search: '', results: [], failed: false })

  useEffect(() => {
    if (!search) return
    let ignore = false
    const timer = setTimeout(async () => {
      try {
        const results = await find(search)
        if (!ignore) setFound({ search, results, failed: false })
      } catch (err) {
        console.error(err)
        if (!ignore) setFound({ search, results: [], failed: true })
      }
    }, SEARCH_DELAY_MS)
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [search, find])

  let message = null
  if (search !== found.search) message = 'Searching...'
  else if (found.failed) message = 'Search failed. Try again.'
  else if (found.results.length === 0) message = `No ${noun} found for "${search}"`

  return { results: found.results, resultsFor: found.search, message }
}

export function useGameSearch(search) {
  return useSearch(search, getGames, 'games')
}

export function usePeopleSearch(search) {
  return useSearch(search, findUsers, 'people')
}
