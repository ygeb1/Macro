import PostThread from './PostThread'

export default function ReviewThread({ item }) {
  const params = new URLSearchParams({ review: item.review_id })
  if (item.reply_id) params.set('reply', item.reply_id)

  return (
    <PostThread
      to={`/games/${item.igdb_id}?${params}`}
      item={item}
      post={{
        name: item.review_author_display_name || item.review_author_username,
        avatarUrl: item.review_author_avatar_url,
        rating: item.review_rating,
        body: item.review_body,
      }}
      replyBody={item.reply_body}
      replyWord="reply"
    />
  )
}
