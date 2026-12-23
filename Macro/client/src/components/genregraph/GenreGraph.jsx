import { useEffect, useState } from 'react'
import { getUserGenres } from '../../api'

const WIDTH = 380
const HEIGHT = 264
const CX = WIDTH / 2
const CY = HEIGHT / 2
const RADIUS = 78
const LABEL_GAP = 30 
const RINGS = 3
const MIN_GENRES = 3 
const LINE_HEIGHT = 16

function point(i, count, radius) {
  const angle = (i / count) * 2 * Math.PI - Math.PI / 2
  return { x: CX + radius * Math.cos(angle), y: CY + radius * Math.sin(angle) }
}

function polygon(radii) {
  return radii
    .map((radius, i) => point(i, radii.length, radius))
    .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')
}


function spread(genres) {
  const half = Math.ceil(genres.length / 2)
  return genres.slice(0, half).flatMap((genre, i) => [genre, genres[i + half]]).filter(Boolean)
}

// Shortens and wraps long genre names
function labelLines(name) {
  const words = name.replace(/\s*[(/].*$/, '').split(' ')
  const lines = ['']
  for (const word of words) {
    const joined = `${lines.at(-1)} ${word}`.trim()
    if (lines.at(-1) && joined.length > 12) lines.push(word)
    else lines[lines.length - 1] = joined
  }
  return lines
}

function GenreLabel({ genre, index, count }) {
  const { x, y } = point(index, count, RADIUS + LABEL_GAP)
  const lines = labelLines(genre.name)
  const side = Math.round(x - CX)
  const anchor = side === 0 ? 'middle' : side > 0 ? 'start' : 'end'
  const extra = (lines.length - 1) * LINE_HEIGHT
  const shift = y < CY - RADIUS ? extra : y > CY + RADIUS ? 0 : extra / 2

  return (
    <text textAnchor={anchor} dominantBaseline="middle" className="fill-white text-sm font-bold">
      <title>{`${genre.name}: ${genre.count} ${genre.count === 1 ? 'game' : 'games'}`}</title>
      {lines.map((line, i) => (
        <tspan key={i} x={x} y={y - shift + i * LINE_HEIGHT}>{line}</tspan>
      ))}
    </text>
  )
}

function GenreGraph({ userId, gameCount }) {
  const [genres, setGenres] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    getUserGenres(userId)
      .then(data => {
        if (cancelled) return
        setGenres(spread(data))
        setFailed(false)
      })
      .catch(err => {
        console.error('Could not load genres:', err)
        if (!cancelled) setFailed(true)
      })
    return () => { cancelled = true }
  }, [userId, gameCount])

  const hasShape = !failed && genres?.length >= MIN_GENRES
  const count = hasShape ? genres.length : 6
  const max = hasShape ? Math.max(...genres.map(g => g.count)) : 1
  const message = failed ? "Couldn't load genres" : genres && !hasShape ? 'Not enough games played yet' : null

  return (
    <div>
      <h3 className="mb-3 text-center text-sm font-semibold text-zinc-400 uppercase tracking-wider">Most Played Genres</h3>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full overflow-visible"
        role="img"
        aria-label={hasShape
          ? `Most played genres: ${genres.map(g => `${g.name} (${g.count})`).join(', ')}`
          : message || 'Loading most played genres'}
      >
        {hasShape && (
          <polygon points={polygon(genres.map(g => (g.count / max) * RADIUS))} className="fill-[#B68EDA]" />
        )}
        <g className={`fill-none ${message ? 'stroke-white/5' : 'stroke-white/20'}`} strokeWidth="1.5">
          {Array.from({ length: RINGS }, (_, i) => (
            <polygon key={i} points={polygon(Array(count).fill((RADIUS * (i + 1)) / RINGS))} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const end = point(i, count, RADIUS + 10)
            return <line key={i} x1={CX} y1={CY} x2={end.x} y2={end.y} />
          })}
        </g>
        {hasShape && genres.map((genre, i) => (
          <GenreLabel key={genre.name} genre={genre} index={i} count={count} />
        ))}
        {message && (
          <text x={CX} y={CY} textAnchor="middle" dominantBaseline="middle" className="fill-zinc-300 text-sm">
            {message}
          </text>
        )}
      </svg>
    </div>
  )
}

export default GenreGraph
