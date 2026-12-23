import './loader.css'

// four face buttons
const BUTTONS = [
  'left-1/2 top-0 -translate-x-1/2',
  'right-0 top-1/2 -translate-y-1/2',
  'left-1/2 bottom-0 -translate-x-1/2',
  'left-0 top-1/2 -translate-y-1/2',
]

export default function Loader({ label = 'Loading', fullScreen = false }) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-4 ${fullScreen ? 'min-h-screen' : 'py-8'}`}
    >
      <div className="relative size-12" aria-hidden="true">
        {BUTTONS.map((position, i) => (
          <span key={position} className={`absolute ${position} size-3.5 rounded-full bg-zinc-800/80 ring-1 ring-purple-900/40`}>
            <span
              className="macro-press absolute inset-0 rounded-full bg-linear-to-br from-[blueviolet] to-[violet]"
              style={{ animationDelay: `${i * 0.3}s` }}
            />
          </span>
        ))}
      </div>
      <p className="text-xs uppercase tracking-[0.3em] text-[#B68EDA]">{label}</p>
      <p className="macro-hint -mt-2 text-xs text-zinc-600">
        Waking up the server. This can take up to a minute.
      </p>
    </div>
  )
}
