import { useState, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'

// Ask before leaving a page with unsaved changes
export default function useLeaveWarning(hasChanges, allowedPath) {
  const [pendingLogout, setPendingLogout] = useState(null)
  const loggingOut = useRef(false)

  const blocker = useBlocker(({ nextLocation }) =>
    hasChanges && !loggingOut.current && nextLocation.pathname !== allowedPath)

  // Browsers show their own message here
  useEffect(() => {
    if (!hasChanges) return
    const warn = e => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasChanges])

  // Resolves to whether logging out can go ahead
  async function confirmLogout() {
    if (hasChanges) {
      const confirmed = await new Promise(resolve => setPendingLogout({ resolve }))
      setPendingLogout(null)
      if (!confirmed) return false
    }
    loggingOut.current = true
    return true
  }

  return {
    isAsking: blocker.state === 'blocked' || pendingLogout !== null,
    confirmLogout,
    stay() {
      pendingLogout?.resolve(false)
      if (blocker.state === 'blocked') blocker.reset()
    },
    leave() {
      pendingLogout?.resolve(true)
      if (blocker.state === 'blocked') blocker.proceed()
    },
  }
}
