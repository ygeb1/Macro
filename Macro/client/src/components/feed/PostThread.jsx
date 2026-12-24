import { Link } from 'react-router-dom'
import ThreadPost from './ThreadPost'

// A review or guide with replies under it
export default function PostThread({ to, post, item, replyBody, replyWord }) {
  const replies = item.thread?.replies ?? (replyBody ? [{
    id: item.reply_id,
    username: item.actor_username,
    display_name: item.actor_display_name,
    avatar_url: item.actor_avatar_url,
    body: replyBody,
  }] : [])
  const hidden = item.thread ? item.thread.reply_count - replies.length : 0

  return (
    <Link
      to={to}
      className="block sm:ml-12 bg-zinc-800/50 rounded-lg p-3 hover:bg-zinc-800 transition-colors"
    >
      <ThreadPost {...post} connected={replies.length > 0} />
      {replies.map((reply, i) => (
        <ThreadPost
          key={reply.id}
          name={reply.display_name || reply.username}
          avatarUrl={reply.avatar_url}
          body={reply.body}
          connected={i < replies.length - 1}
        />
      ))}
      {hidden > 0 && (
        <p className="mt-3 ml-10 text-xs font-medium text-[#B68EDA]">
          View {hidden} more {hidden === 1 ? replyWord : replyWord.replace(/y$/, 'ie') + 's'}
        </p>
      )}
    </Link>
  )
}
