import { Link } from 'react-router-dom'
import Avatar from './Avatar'

function UserList({ users, emptyText }) {
  if (users.length === 0) {
    return <p className="text-zinc-500 text-sm">{emptyText}</p>
  }

  return (
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 gap-4">
      {users.map(user => (
        <Link
          key={user.id}
          to={`/users/${user.id}`}
          className="bg-[#1a1025] rounded-xl p-4 border border-purple-900/30 hover:border-purple-500/50 transition-colors flex items-center gap-3"
        >
          <Avatar url={user.avatar_url} username={user.username} className="w-10 h-10" />
          <div className="min-w-0 flex-1">
            <p className="text-white text-sm font-medium truncate">
              {user.display_name || user.username}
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
      ))}
    </div>
  )
}

export default UserList
