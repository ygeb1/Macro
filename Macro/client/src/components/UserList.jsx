import { Link } from 'react-router-dom'
import Avatar from './Avatar'
import LockIcon from './LockIcon'

// renderActions adds buttons to each person's card
function UserList({ users, emptyText, renderActions }) {
  if (users.length === 0) {
    return <p className="text-zinc-500 text-sm">{emptyText}</p>
  }

  return (
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 gap-4">
      {users.map(user => (
        <div
          key={user.id}
          className="bg-[#1a1025] rounded-xl border border-purple-900/30 hover:border-purple-500/50 transition-colors"
        >
          <Link to={`/users/${user.id}`} className="flex items-center gap-3 p-4">
            <Avatar url={user.avatar_url} username={user.username} className="w-10 h-10" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-white text-sm font-medium">
                <span className="truncate">{user.display_name || user.username}</span>
                {user.is_private && <LockIcon className="w-3.5 h-3.5 text-zinc-500" />}
              </p>
              <p className="text-zinc-500 text-xs truncate">
                {user.status || `@${user.username}`}
              </p>
            </div>
            {!!user.is_mutual && (
              <span className="text-xs text-green-400 bg-green-900/20 px-2 py-0.5 rounded-full border border-green-900/40 shrink-0">
                Friends
              </span>
            )}
          </Link>
          {renderActions && <div className="flex gap-2 px-4 pb-4">{renderActions(user)}</div>}
        </div>
      ))}
    </div>
  )
}

export default UserList
