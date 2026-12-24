import { useState, useEffect, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  getForYouFeed,
  getFollowingFeed,
  getTrendingFeed,
} from '../../api'
import FeedItem from '../../components/feed/FeedItem'
import GameCarousel from '../../components/carousel/GameCarousel'
import Header from '../../components/header/header'
import Radio from '../../components/radio/radio'
import Loader from '../../components/loader/Loader'
import LoginPrompt from '../../components/LoginPrompt'
import Welcome from './Welcome'
import PlaylistCard from '../../components/PlaylistCard'

const CAROUSEL_TITLES = {
  trending: 'Trending Games',
  mixed: 'Trending & Top New Releases',
  top_rated: 'Top New Releases',
}

const EMPTY_LINKS = {
  foryou: { to: '/profile?tab=following', label: 'Choose genres' },
  following: { to: '/search?tab=people', label: 'Find people' },
}

const LOGIN_MESSAGES = {
  foryou: 'to follow genres and see posts about the games you like.',
  following: 'to follow people and see what they are up to.',
}

// New activity can push an item already shown onto the next page
function addNewItems(tab, shown, newItems) {
  // For You has one card per review or guide
  const keyOf = item => (tab === 'foryou' && (item.review_id || item.guide_id)) || item.id
  const keys = new Set(shown.map(keyOf))
  return [...shown, ...newItems.filter(item => !keys.has(keyOf(item)))]
}

function EmptyState({ tab }) {
  const messages = {
    home: "No trending activity yet, start reviewing games!",
    foryou: "Nothing here yet. Follow more genres to see reviews, guides and playlists about them.",
    following: "Nothing here yet. Follow people to see what they play, review and write.",
  }
  return (
    <div className="text-center py-16">
      <p className="text-zinc-600">{messages[tab]}</p>
      {EMPTY_LINKS[tab] && (
        <Link
          to={EMPTY_LINKS[tab].to}
          className="inline-block mt-5 px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors"
        >
          {EMPTY_LINKS[tab].label}
        </Link>
      )}
    </div>
  )
}

function CarouselSection({ title, games = [], activity = [] }) {
  if (games.length === 0) return null
  return (
    <div>
      <GameCarousel title={title} games={games} />
      <div className="mt-4 sm:px-12">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Recent Activity
        </h3>
        {activity.length > 0 ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {activity.map(item => (
              <FeedItem key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-600">No activity on these games yet.</p>
        )}
      </div>
    </div>
  )
}

function PopularPlaylists({ playlists = [] }) {
  if (playlists.length === 0) return null
  return (
    <section className="sm:px-12">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Popular Playlists</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {playlists.map(playlist => (
          <PlaylistCard key={playlist.id} playlist={playlist} />
        ))}
      </div>
    </section>
  )
}

function Dashboard({ user, sqlUser}) {
  const [activeTab, setActiveTab] = useState('home')
  const [items, setItems] = useState([])
  const [home, setHome] = useState(null) 
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [error, setError] = useState(false)
  const bottomRef = useRef(null)
  const loadingRef = useRef(false)
  const requestIdRef = useRef(0)
  const signedIn = Boolean(user)
  const needsLogin = !signedIn && activeTab !== 'home'

  const fetchFeed = useCallback((tab, pageNum) => {
    if (loadingRef.current) return
    loadingRef.current = true
    const requestId = requestIdRef.current
    const isCurrent = () => requestId === requestIdRef.current

    const request =
      tab === 'foryou' ? getForYouFeed(pageNum)
      : tab === 'following' ? getFollowingFeed(pageNum)
      : getTrendingFeed(pageNum)

    request
      .then(data => {
        if (!isCurrent()) return
        if (tab === 'home') {
          setHome(data)
          setHasMore(false)
        } else {
          const newItems = Array.isArray(data) ? data : []
          setItems(prev => pageNum === 0 ? newItems : addNewItems(tab, prev, newItems))
          setHasMore(newItems.length === 10)
        }
        setPage(pageNum)
      })
      .catch(err => {
        if (!isCurrent()) return
        console.error(err)
        setError(true)
        setHasMore(false)
      })
      .finally(() => {
        if (!isCurrent()) return
        loadingRef.current = false
        setLoading(false)
      })
  }, [])

  const loadPage = useCallback((tab, pageNum) => {
    if (loadingRef.current) return
    setLoading(true)
    setError(false)
    fetchFeed(tab, pageNum)
  }, [fetchFeed])

  function handleTabChange(tab) {
    if (tab === activeTab) return
    requestIdRef.current += 1
    loadingRef.current = false
    setItems([])
    setHome(null)
    setPage(0)
    setError(false)
    // Only the home tab loads for signed-out visitors
    const canLoad = signedIn || tab === 'home'
    setHasMore(canLoad)
    setLoading(canLoad)
    setActiveTab(tab)
  }

  useEffect(() => {
    if (!needsLogin) fetchFeed(activeTab, 0)
  }, [activeTab, fetchFeed, needsLogin])

  // Infinite scroll observer
  useEffect(() => {
    if (!hasMore || loading) return

    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) loadPage(activeTab, page + 1)
    }, { threshold: 0.1 })

    if (bottomRef.current) observer.observe(bottomRef.current)
    return () => observer.disconnect()
  }, [hasMore, loading, page, activeTab, loadPage])

  const isEmpty = items.length === 0 && !home?.games?.length && !home?.upcoming?.length

  function handleRetry() {
    setHasMore(true)
    loadPage(activeTab, isEmpty ? 0 : page + 1)
  }

  return (
    <div className="min-h-screen bg-[#0e0a15]">
      <Header radio={<Radio activeTab={activeTab} onTabChange={handleTabChange} />} user={user} sqlUser={sqlUser}/>

      {!signedIn && activeTab === 'home' && (
        <div className="max-w-6xl mx-auto px-4 pt-6">
          <Welcome />
        </div>
      )}

      {home && (
        <div className="max-w-6xl mx-auto px-4 pt-6 space-y-10 empty:hidden">
          <CarouselSection
            title={CAROUSEL_TITLES[home.type]}
            games={home.games}
            activity={home.activity}
          />
          <CarouselSection
            title="Most Anticipated Games"
            games={home.upcoming}
            activity={home.upcomingActivity}
          />
          <PopularPlaylists playlists={home.playlists} />
        </div>
      )}

      <div className="max-w-2xl mx-auto px-4 py-6">

        {/* Feed items */}
        <div className="space-y-3">
          {needsLogin ? (
            <LoginPrompt className="py-16 text-center">{LOGIN_MESSAGES[activeTab]}</LoginPrompt>
          ) : isEmpty && !loading && !error ? (
            <EmptyState tab={activeTab} />
          ) : (
            items.map(item => (
              <FeedItem key={item.id} item={item} />
            ))
          )}
        </div>

        {/* Error state */}
        {error && !loading && (
          <div className="text-center py-8">
            <p className="text-zinc-500 text-sm mb-3">Something went wrong loading this feed.</p>
            <button
              type="button"
              onClick={handleRetry}
              className="text-sm text-[#B68EDA] border border-purple-900/40 rounded-lg px-4 py-1.5 hover:border-purple-500/60 transition-colors"
            >
              Try again
            </button>
          </div>
        )}

        {/* Loading indicator */}
        {loading && <Loader />}

        {/* Infinite scroll trigger */}
        <div ref={bottomRef} className="h-4" />

        {/* End of feed */}
        {!hasMore && !error && items.length > 0 && (
          <p className="text-center text-zinc-700 text-sm py-8">
            You're all caught up
          </p>
        )}
      </div>
    </div>
  )
}

export default Dashboard