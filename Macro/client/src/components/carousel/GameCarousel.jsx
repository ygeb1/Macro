import { useState, useEffect, useRef, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'

const SCREENSHOT_MS = 1500
const SWIPE_PX = 40 

const wideScreen = window.matchMedia('(min-width: 40rem)')

function subscribeToWidth(callback) {
  wideScreen.addEventListener('change', callback)
  return () => wideScreen.removeEventListener('change', callback)
}

function usePerPage() {
  return useSyncExternalStore(subscribeToWidth, () => wideScreen.matches) ? 3 : 2
}


function ScreenshotSlideshow({ screenshots, fallback }) {
  const [shown, setShown] = useState(0) // screenshots shown so far

  useEffect(() => {
    if (screenshots.length < 2) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setShown(n => n + 1), SCREENSHOT_MS)
    return () => clearInterval(timer)
  }, [screenshots.length])

  const active = shown % screenshots.length

  return (
    <div className="relative aspect-video shrink-0 overflow-hidden bg-black">
      {/* Cover shown behind the screenshots */}
      {fallback && <img src={fallback} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      {/* Preload the next screenshot */}
      {screenshots.slice(0, shown + 2).map((src, i) => (
        <img
          key={src}
          src={src}
          alt=""
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
            i === active ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}
    </div>
  )
}

function releaseText(game) {
  if (game.release_label && game.release_label !== 'TBD') return game.release_label
  if (!game.release_date) return 'Release date TBA'
  // IGDB dates are in UTC
  return new Date(game.release_date * 1000).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  })
}

function ScoreBadge({ game }) {
  let content = 'No score yet'
  if (game.total_rating) {
    content = <><span className="text-base font-bold">{Math.round(game.total_rating)}</span>/100</>
  } else if (game.hypes > 0) {
    content = `${game.hypes.toLocaleString()} hyped`
  }
  return (
    <div className="absolute bottom-0 right-0 z-10 rounded-tl-lg bg-linear-to-r from-[blueviolet] to-[#a03fd0] px-2 sm:px-3 py-1 text-xs whitespace-nowrap text-white">
      {content}
    </div>
  )
}

function CarouselCard({ game, visible }) {
  const [active, setActive] = useState(false)
  const cover = game.cover_url?.replace('t_cover_big/', 't_cover_big_2x/')

  return (
    <Link
      to={`/games/${game.igdb_id}`}
      aria-label={game.title}
      inert={!visible}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setActive(true) }}
      onPointerLeave={() => setActive(false)}
      onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setActive(true) }}
      onBlur={() => setActive(false)}
      className="@container relative block aspect-3/4 w-[calc((100%-1rem)/2)] sm:w-[calc((100%-2rem)/3)] shrink-0 overflow-hidden rounded-lg bg-[#160f20] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-300"
    >
      {cover ? (
        <img src={cover} alt="" className="w-full h-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center p-4 text-center text-lg text-zinc-400">
          {game.title}
        </div>
      )}

      {active && (
        <div className="absolute inset-0 flex flex-col bg-linear-to-br from-[#1f152e] to-[#3b1a5c] transition-opacity duration-200 starting:opacity-0">
          <ScreenshotSlideshow screenshots={game.screenshots || []} fallback={cover} />
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-4 pb-10">
            <h3 className="shrink-0 truncate text-lg font-semibold text-white">{game.title}</h3>
            {game.genres?.length > 0 && (
              <div className="flex max-h-11 shrink-0 flex-wrap gap-1 overflow-hidden">
                {game.genres.slice(0, 3).map(g => (
                  <span key={g.id} className="rounded bg-purple-500/25 px-1.5 py-0.5 text-xs text-purple-200">
                    {g.name}
                  </span>
                ))}
              </div>
            )}
            {game.summary && (
              <p className="hidden @[17rem]:line-clamp-3 @xs:line-clamp-5 text-sm leading-snug text-zinc-300">{game.summary}</p>
            )}
          </div>
          <p className="absolute bottom-0 left-0 px-4 pb-2 text-xs text-[#B68EDA]">{releaseText(game)}</p>
        </div>
      )}

      <ScoreBadge game={game} />
    </Link>
  )
}

function Arrow({ direction, onClick, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === 'left' ? 'Previous games' : 'Next games'}
      className={`shrink-0 cursor-pointer rounded-lg text-[#B68EDA] hover:bg-purple-500/10 hover:text-white transition-colors ${className}`}
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d={direction === 'left' ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  )
}

export default function GameCarousel({ title, games }) {
  const perPage = usePerPage()
  const [selectedPage, setPage] = useState(0)
  const swipeStart = useRef(null)
  const pageCount = Math.ceil(games.length / perPage)
  const page = Math.min(selectedPage, pageCount - 1)
  const start = Math.min(page * perPage, Math.max(games.length - perPage, 0))

  const turn = step => setPage((page + step + pageCount) % pageCount)

  function handleTouchStart(e) {
    swipeStart.current = e.touches.length === 1
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
      : null
  }

  function handleTouchEnd(e) {
    if (!swipeStart.current) return
    const dx = e.changedTouches[0].clientX - swipeStart.current.x
    const dy = e.changedTouches[0].clientY - swipeStart.current.y
    swipeStart.current = null
    if (pageCount > 1 && Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1)
  }

  return (
    <section aria-label={title}>
      <h2 className="mb-3 sm:px-12 text-xs font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>

      <div className="flex items-center gap-2">
        {pageCount > 1 && <Arrow direction="left" onClick={() => turn(-1)} className="hidden sm:block py-8" />}
        <div
          className="min-w-0 flex-1 overflow-hidden touch-pan-y touch-pinch-zoom"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => { swipeStart.current = null }}
        >
          <div
            className="flex gap-4 transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{ transform: `translateX(calc(${-start} * (100% + 1rem) / ${perPage}))` }}
          >
            {games.map((game, i) => (
              <CarouselCard
                key={game.igdb_id}
                game={game}
                visible={i >= start && i < start + perPage}
              />
            ))}
          </div>
        </div>
        {pageCount > 1 && <Arrow direction="right" onClick={() => turn(1)} className="hidden sm:block py-8" />}
      </div>

      {pageCount > 1 && (
        <div className="mt-2 flex items-center justify-between sm:justify-center">
          <Arrow direction="left" onClick={() => turn(-1)} className="sm:hidden" />
          <div className="flex">
            {Array.from({ length: pageCount }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPage(i)}
                aria-label={`Page ${i + 1} of ${pageCount}`}
                aria-current={i === page ? 'true' : undefined}
                className="group cursor-pointer px-1 py-2"
              >
                <span className={`block h-2 w-2 sm:w-5 rounded-full transition-colors ${
                  i === page ? 'bg-[violet]' : 'bg-purple-300/20 group-hover:bg-purple-300/50'
                }`} />
              </button>
            ))}
          </div>
          <Arrow direction="right" onClick={() => turn(1)} className="sm:hidden" />
        </div>
      )}
    </section>
  )
}
