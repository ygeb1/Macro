import { useState } from 'react'

const RATINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function getColors(rating, shown) {
  if (rating === shown) return 'bg-linear-to-br from-[blueviolet] to-[#a03fd0] border-[#B68EDA] text-white'
  if (rating < shown) return 'bg-purple-900/50 border-purple-700/60 text-[#B68EDA]'
  return 'bg-[#1a1025] border-purple-900/40 text-zinc-500'
}

function RatingPicker({ value, onChange }) {
  const [hovered, setHovered] = useState(0)
  const shown = hovered || value

  return (
    <fieldset className="max-w-md">
      <legend className="flex w-full items-baseline justify-between mb-2 text-sm text-zinc-400">
        Rating
        <span className="text-lg leading-none font-bold text-white">
          {shown || '–'}
          <span className="text-sm text-zinc-500">/10</span>
        </span>
      </legend>
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5" onMouseLeave={() => setHovered(0)}>
        {RATINGS.map(rating => (
          <label
            key={rating}
            onMouseEnter={() => setHovered(rating)}
            className={`relative flex h-10 items-center justify-center rounded-lg border text-sm font-bold cursor-pointer transition-colors has-focus-visible:ring-2 has-focus-visible:ring-[#B68EDA] ${getColors(rating, shown)}`}
          >
            <input
              type="radio"
              name="rating"
              value={rating}
              checked={value === rating}
              onChange={() => {
                onChange(rating)
                setHovered(0)
              }}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
            {rating}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export default RatingPicker
