import { useEffect, useRef, useState } from 'react'

const COVER_WIDTH = 64
const GAP = 8
const MIN_COVERS = 5

const TILE_CLASS = 'aspect-8/11 w-full rounded-lg'
const BOX_CLASS = `${TILE_CLASS} bg-purple-900/20 flex items-center justify-center`

// One row of game covers that fills the available width
function CoverRow({ games }) {
  const rowRef = useRef(null)
  const [columns, setColumns] = useState(MIN_COVERS)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const fitting = Math.floor((entry.contentRect.width + GAP) / (COVER_WIDTH + GAP))
      setColumns(Math.max(MIN_COVERS, fitting))
    })
    observer.observe(rowRef.current)
    return () => observer.disconnect()
  }, [])

  // The last space shows how many games are left
  const shown = games.length > columns ? games.slice(0, columns - 1) : games
  const hiddenCount = games.length - shown.length

  return (
    <div
      ref={rowRef}
      className="grid mb-6"
      style={{ gap: GAP, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {shown.map(game => (
        game.cover_url ? (
          <img key={game.id} src={game.cover_url} alt={game.title} className={`${TILE_CLASS} object-cover`} />
        ) : (
          <div key={game.id} className={`${BOX_CLASS} text-zinc-700 text-xs`}>?</div>
        )
      ))}
      {hiddenCount > 0 && (
        <div className={`${BOX_CLASS} text-zinc-500 text-sm font-medium`}>+{hiddenCount}</div>
      )}
    </div>
  )
}

export default CoverRow
