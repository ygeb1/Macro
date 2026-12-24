import { useCallback, useEffect, useState } from 'react'
import { getNotifications } from '../../api'

const REFRESH_MS = 60 * 1000

// Kept between pages so moving around doesn't reload them
let cache = { userId: null, items: [], loadedAt: 0 }

const seenKey = userId => `notifications-seen-${userId}`

export function useNotifications(userId) {
  const [items, setItems] = useState(cache.userId === userId ? cache.items : [])
  const [seenAt, setSeenAt] = useState(() => localStorage.getItem(seenKey(userId)) || '')
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(() => {
    if (cache.userId === userId && Date.now() - cache.loadedAt < REFRESH_MS) return
    getNotifications()
      .then(loaded => {
        cache = { userId, items: loaded, loadedAt: Date.now() }
        setItems(loaded)
        setFailed(false)
      })
      .catch(err => {
        console.error(err)
        setFailed(true)
      })
  }, [userId])

  useEffect(refresh, [refresh])

  // This browser remembers the newest one seen
  function markSeen() {
    if (!items[0]) return
    localStorage.setItem(seenKey(userId), items[0].created_at)
    setSeenAt(items[0].created_at)
  }

  return { items, seenAt, unread: items.filter(n => n.created_at > seenAt).length, failed, refresh, markSeen }
}
