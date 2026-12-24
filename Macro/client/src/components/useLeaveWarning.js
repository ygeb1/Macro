import { useState, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'

// Ask before leaving a page with unsaved changes
// With saveFirst, only asks if saving fails
export default function useLeaveWarning(hasChanges, allowedPath, saveFirst) {
  const [pendingLogout, setPendingLogout] = useState(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const loggingOut = useRef(false)

  const blocker = useBlocker(({ nextLocation }) =>
    hasChanges && !loggingOut.current && nextLocation.pathname !== allowedPath)

  const isBlocked = blocker.state === 'blocked'
  useEffect(() => {
    if (!isBlocked || !saveFirst) return
    saveFirst().then(isSaved => (isSaved ? blocker.proceed() : setSaveFailed(true)))
    // Saves once for each attempt to leave
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBlocked])

  // Browsers show their own message here
  useEffect(() => {
    if (!hasChanges) return
    const warn = e => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasChanges])

  // Resolves to whether logging out can go ahead
  async function confirmLogout() {
    if (hasChanges && !(saveFirst && await saveFirst())) {
      const confirmed = await new Promise(resolve => setPendingLogout({ resolve }))
      setPendingLogout(null)
      if (!confirmed) return false
    }
    loggingOut.current = true
    return true
  }

  return {
    isLeaving: isBlocked,
    isAsking: (isBlocked && (!saveFirst || saveFailed)) || pendingLogout !== null,
    confirmLogout,
    stay() {
      setSaveFailed(false)
      pendingLogout?.resolve(false)
      if (isBlocked) blocker.reset()
    },
    leave() {
      pendingLogout?.resolve(true)
      if (isBlocked) blocker.proceed()
    },
  }
}
