import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Menu, MenuHandler, MenuList, MenuItem } from '@material-tailwind/react'
import Avatar from '../Avatar'
import { useNotifications } from './useNotifications'

const ACTIONS = {
  follow: 'followed you',
  follow_request: 'asked to follow you',
  review_like: 'liked your review of',
  reply: 'replied to your review of',
  playlist_like: 'liked your playlist',
  guide_like: 'liked your guide',
  guide_comment: 'commented on your guide',
  comment_reply: 'replied to your comment on',
}

function getLink(n) {
  if (n.type === 'follow') return `/users/${n.user_id}`
  if (n.type === 'follow_request') return '/profile?tab=followers'
  if (n.playlist_id) return `/playlists/${n.playlist_id}`
  if (n.guide_id) return `/guides/${n.guide_id}${n.reply_id ? `?comment=${n.reply_id}` : ''}`
  return `/games/${n.igdb_id}?review=${n.review_id}${n.reply_id ? `&reply=${n.reply_id}` : ''}`
}

function Notifications({ userId }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  // Stays highlighted while the list is open
  const [newSince, setNewSince] = useState('')
  const { items, seenAt, unread, failed, refresh, markSeen } = useNotifications(userId)

  function handleOpen(isOpen) {
    setOpen(isOpen)
    if (!isOpen) return
    setNewSince(seenAt)
    markSeen()
    refresh()
  }

  return (
    <Menu open={open} handler={handleOpen} placement="bottom-end" offset={8}>
      <MenuHandler>
        <button
          type="button"
          aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
          className={`relative p-2.5 lg:p-3.5 rounded-xl border transition-colors cursor-pointer hover:text-white hover:bg-purple-500/15 hover:border-purple-500/50 focus-visible:outline-2 focus-visible:outline-purple-400 ${
            open ? 'text-white bg-purple-500/15 border-purple-500/50' : 'text-[#B68EDA] bg-[#1f152e]/60 border-gray-300/10'
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0" />
          </svg>
          {unread > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-5 px-1 text-xs leading-5 font-bold text-center text-white bg-purple-600 rounded-full">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </MenuHandler>
      <MenuList className="z-30 w-80 max-w-[calc(100vw-2rem)] max-h-96 overflow-y-auto p-1.5 bg-[#1a1025] border border-purple-500/30 rounded-xl shadow-xl shadow-black/50 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent]">
        {items.length === 0 ? (
          <MenuItem disabled className="px-3 py-6 text-sm text-center text-zinc-400 opacity-100">
            {failed ? "Notifications couldn't load." : 'Nothing yet. Follows, likes and replies show up here.'}
          </MenuItem>
        ) : items.map(n => (
          <MenuItem
            key={n.id}
            onClick={() => nav(getLink(n))}
            className={`flex items-start gap-3 px-3 py-2.5 rounded-lg text-left font-sans text-sm text-zinc-400 hover:bg-purple-500/20 focus:bg-purple-500/20 active:bg-purple-500/30 ${
              n.created_at > newSince ? 'bg-purple-500/10' : ''
            }`}
          >
            <Avatar url={n.avatar_url} username={n.username} className="w-9 h-9 text-sm" />
            <span className="flex-1 min-w-0 wrap-anywhere">
              <span className="font-semibold text-white">{n.display_name || n.username}</span>{' '}
              {ACTIONS[n.type]}{' '}
              {!n.type.startsWith('follow') && <span className="text-[#d9c3ee]">{n.subject || 'a game'}</span>}
              {n.body && <span className="block mt-0.5 text-zinc-500 line-clamp-2">{n.body}</span>}
              <span className="block mt-0.5 text-xs text-zinc-600">{new Date(n.created_at).toLocaleDateString()}</span>
            </span>
          </MenuItem>
        ))}
      </MenuList>
    </Menu>
  )
}

export default Notifications
