import PostThread from './PostThread'

// The guide that was liked or commented on
export default function GuideThread({ item }) {
  return (
    <PostThread
      to={`/guides/${item.guide_id}${item.reply_id ? `?comment=${item.reply_id}` : ''}`}
      item={item}
      post={{
        name: item.guide_author_display_name || item.guide_author_username,
        avatarUrl: item.guide_author_avatar_url,
        title: item.guide_title,
        body: item.guide_summary,
      }}
      replyBody={item.guide_comment_body}
      replyWord="comment"
    />
  )
}
