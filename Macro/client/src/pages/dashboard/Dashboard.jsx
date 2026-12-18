import { useState, useEffect, useRef, useCallback } from 'react'
import {
  getFriendsFeed,
  getFollowingFeed,
  getTrendingFeed,
} from '../../api'
import FeedItem from '../../components/feed/FeedItem'
import GameCard from '../../components/feed/GameCard'
import Header from '../../components/header/header'
import Radio from '../../components/radio/radio'

const PAGE_SIZE = 10

const EMPTY_MESSAGES = {
  trending: "No trending activity yet — start reviewing games!",
  following: "Follow some genres or platforms to see activity here.",
  friends: "Follow other users and they follow you back to see friend activity.",
}

function EmptyState({ tab }) {
  return (
    <div className="text-center py-16">
      <p className="text-zinc-600">{EMPTY_MESSAGES[tab]}</p>
    </div>
  )
}

function ErrorState({ onRetry }) {
  return (
    <div className="text-center py-8">
      <p className="text-zinc-500 text-sm mb-3">Something went wrong loading this feed.</p>
      <button
        type="button"
        onClick={onRetry}
        className="text-sm text-[#B68EDA] border border-purple-900/40 rounded-lg px-4 py-1.5 hover:border-purple-500/60 transition-colors"
      >
        Try again
      </button>
    </div>
  )
}

function Dashboard({ user, sqlUser }) {
  const [activeTab, setActiveTab] = useState('trending')
  const [items, setItems] = useState([])
  const [trendingGames, setTrendingGames] = useState([])
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [error, setError] = useState(false)
  const bottomRef = useRef(null)

  // Only one request may be in flight at a time. The ref is updated
  // synchronously, so the scroll observer can't start a second request
  // before React re-renders with loading = true.
  const inFlightRef = useRef(false)
  // Incremented on every tab change so responses for a tab the user has
  // already left are ignored instead of being mixed into the new tab.
  const requestIdRef = useRef(0)

  // Callers set loading/error before calling this; it only updates state
  // once the request settles.
  const fetchFeed = useCallback((tab, pageNum) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    const requestId = requestIdRef.current
    const isCurrent = () => requestId === requestIdRef.current

    const request =
      tab === 'friends' ? getFriendsFeed(pageNum)
      : tab === 'following' ? getFollowingFeed(pageNum)
      : getTrendingFeed(pageNum)

    return request
      .then(data => {
        if (!isCurrent()) return
        if (tab === 'trending') {
          const games = data?.games || []
          const activity = data?.activity || []
          setTrendingGames(prev => pageNum === 0 ? games : [...prev, ...games])
          setItems(prev => pageNum === 0 ? activity : [...prev, ...activity])
          setHasMore(games.length === PAGE_SIZE)
        } else {
          const newItems = Array.isArray(data) ? data : []
          setItems(prev => pageNum === 0 ? newItems : [...prev, ...newItems])
          setHasMore(newItems.length === PAGE_SIZE)
        }
        setPage(pageNum)
      })
      .catch(err => {
        if (!isCurrent()) return
        console.error(err)
        // Stop paging on failure. Without this the scroll trigger stays in
        // view and keeps requesting the next page forever.
        setError(true)
        setHasMore(false)
      })
      .finally(() => {
        if (!isCurrent()) return
        inFlightRef.current = false
        setLoading(false)
      })
  }, [])

  const loadPage = useCallback((tab, pageNum) => {
    if (inFlightRef.current) return
    setLoading(true)
    setError(false)
    fetchFeed(tab, pageNum)
  }, [fetchFeed])

  function handleTabChange(tab) {
    if (tab === activeTab) return
    setItems([])
    setTrendingGames([])
    setPage(0)
    setHasMore(true)
    setError(false)
    setLoading(true)
    setActiveTab(tab)
  }

  // Load the first page whenever the tab changes
  useEffect(() => {
    requestIdRef.current += 1
    inFlightRef.current = false
    fetchFeed(activeTab, 0)
  }, [activeTab, fetchFeed])

  // Infinite scroll observer
  useEffect(() => {
    if (!hasMore || loading || error) return

    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        loadPage(activeTab, page + 1)
      }
    }, { threshold: 0.1 })

    if (bottomRef.current) observer.observe(bottomRef.current)
    return () => observer.disconnect()
  }, [hasMore, loading, error, page, activeTab, loadPage])

  function handleRetry() {
    setHasMore(true)
    const isFirstPage = items.length === 0 && trendingGames.length === 0
    loadPage(activeTab, isFirstPage ? 0 : page + 1)
  }

  const isEmpty = items.length === 0 && trendingGames.length === 0

  return (
    <div className="min-h-screen bg-[#0e0a15]">
      <Header radio={<Radio activeTab={activeTab} onTabChange={handleTabChange} />} user={user} sqlUser={sqlUser}/>

      <div className="max-w-2xl mx-auto px-4 py-6">

        {/* Trending games section */}
        {activeTab === 'trending' && trendingGames.length > 0 && (
          <div className="mb-6">
            <h2 className="text-zinc-400 text-xs font-semibold uppercase tracking-wider mb-3">
              Trending Games
            </h2>
            <div className="space-y-2">
              {trendingGames.map(game => (
                <GameCard key={game.igdb_id} game={game} />
              ))}
            </div>
            {items.length > 0 && (
              <h2 className="text-zinc-400 text-xs font-semibold uppercase tracking-wider mt-6 mb-3">
                Recent Activity
              </h2>
            )}
          </div>
        )}

        {/* Feed items */}
        <div className="space-y-3">
          {isEmpty && !loading && !error ? (
            <EmptyState tab={activeTab} />
          ) : (
            items.map(item => (
              <FeedItem key={item.id} item={item} />
            ))
          )}
        </div>

        {/* Error state */}
        {error && !loading && <ErrorState onRetry={handleRetry} />}

        {/* Loading indicator */}
        {loading && (
          <div className="text-center py-8 text-zinc-600 text-sm">
            Loading...
          </div>
        )}

        {/* Infinite scroll trigger */}
        <div ref={bottomRef} className="h-4" />

        {/* End of feed */}
        {!hasMore && !error && !isEmpty && (
          <p className="text-center text-zinc-700 text-sm py-8">
            You're all caught up
          </p>
        )}
      </div>
    </div>
  )
}

export default Dashboard
