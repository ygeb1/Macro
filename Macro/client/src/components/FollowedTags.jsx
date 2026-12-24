import { useEffect, useState } from 'react'
import { followTag, getTagFollows, unfollowTag } from '../api'
import { GENRES } from '../genres'
import { useMessages } from './messagesContext'

const HEADING_CLASS = 'mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500'

const isSame = (a, b) => a.tag_type === b.tag_type && a.tag_id === b.tag_id

function Tag({ tag, following, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={following}
      className={`px-3.5 py-2 text-sm rounded-full border transition-colors cursor-pointer ${
        following
          ? 'bg-purple-700 border-purple-500 text-white'
          : 'bg-[#1a1025] border-purple-900/40 text-[#B68EDA] hover:border-purple-500'
      }`}
    >
      {following ? '✓ ' : '+ '}{tag.tag_name}
    </button>
  )
}

// Genres to follow, and the other tags already followed
function FollowedTags({ genresOnly, onChange }) {
  const { showError } = useMessages()
  const [follows, setFollows] = useState([])
  const [others, setOthers] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getTagFollows()
      .then(tags => {
        setFollows(tags)
        setOthers(tags.filter(tag => tag.tag_type !== 'genre'))
      })
      .catch(() => showError("Couldn't load what you follow."))
      .finally(() => setLoading(false))
  }, [showError])

  const isFollowing = tag => follows.some(f => isSame(f, tag))

  async function handleToggle(tag) {
    const following = isFollowing(tag)
    const next = following ? follows.filter(f => !isSame(f, tag)) : [...follows, tag]
    try {
      if (following) await unfollowTag(tag.tag_type, tag.tag_id)
      else await followTag(tag.tag_type, tag.tag_id, tag.tag_name)
      setFollows(next)
      onChange?.(next)
    } catch {
      showError("That didn't save. Please try again.")
    }
  }

  if (loading) return <p className="text-sm text-zinc-500">Loading...</p>

  const genres = GENRES.map(({ id, name }) => ({ tag_type: 'genre', tag_id: id, tag_name: name }))

  return (
    <div className="space-y-6">
      <section>
        {!genresOnly && <h3 className={HEADING_CLASS}>Genres</h3>}
        <div className="flex flex-wrap gap-2">
          {genres.map(tag => (
            <Tag key={tag.tag_id} tag={tag} following={isFollowing(tag)} onClick={() => handleToggle(tag)} />
          ))}
        </div>
      </section>
      {!genresOnly && others.length > 0 && (
        <section>
          <h3 className={HEADING_CLASS}>Platforms, themes and more</h3>
          <div className="flex flex-wrap gap-2">
            {others.map(tag => (
              <Tag key={`${tag.tag_type}-${tag.tag_id}`} tag={tag} following={isFollowing(tag)} onClick={() => handleToggle(tag)} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default FollowedTags
