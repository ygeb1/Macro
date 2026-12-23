import { useState } from 'react'

// Falls back to the first letter of the username
function Avatar({ url, username, className = '' }) {
  const [brokenUrl, setBrokenUrl] = useState(null)

  if (url && url !== brokenUrl) {
    return (
      <img
        src={url}
        alt={username}
        onError={() => setBrokenUrl(url)}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    )
  }

  return (
    <div className={`rounded-full bg-purple-900 flex items-center justify-center font-bold text-white shrink-0 ${className}`}>
      {username?.[0]?.toUpperCase()}
    </div>
  )
}

export default Avatar
