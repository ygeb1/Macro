function ThreadPost({ name, avatarUrl, rating, title, body, connected }) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center shrink-0">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover" />
        ) : (
          <div className="w-7 h-7 rounded-full bg-purple-900 flex items-center justify-center text-white text-xs font-bold">
            {name?.[0]?.toUpperCase()}
          </div>
        )}
        {connected && <div className="flex-1 w-0.5 mt-1 bg-purple-900/60" />}
      </div>
      <div className={`min-w-0 flex-1 text-sm ${connected ? 'pb-4' : ''}`}>
        <div className="flex items-center gap-2">
          <span className="text-[#B68EDA] font-medium truncate">{name}</span>
          {rating && (
            <span className="text-white font-bold text-xs shrink-0">
              {rating}<span className="text-zinc-500">/10</span>
            </span>
          )}
        </div>
        {title && <p className="mt-0.5 font-medium text-white wrap-anywhere">{title}</p>}
        {body && (
          <p className="text-zinc-300 mt-0.5 leading-relaxed line-clamp-3 wrap-break-word">{body}</p>
        )}
      </div>
    </div>
  )
}

export default ThreadPost
