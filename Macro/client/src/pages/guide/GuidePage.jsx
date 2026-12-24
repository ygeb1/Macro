import { useState, useEffect, useRef } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import Header from '../../components/header/header'
import LoginPrompt from '../../components/LoginPrompt'
import NotFound from '../../components/NotFound'
import PostText from '../../components/PostText'
import { useMessages } from '../../components/messagesContext'
import { useLogin } from '../../components/useLogin'
import { GuideChapters, GuideIntro } from './GuideContent'
import { chapterName } from './guideBlocks'

import {
  getGuide,
  likeGuide,
  unlikeGuide,
  getGuideComments,
  postGuideComment,
  updateGuideComment,
  deleteGuideComment,
} from '../../api'

// Comment 
function Comment({ comment, user, allComments, onReply, onEdit, onDelete, linkedId, depth = 0 }) {
  const { showError } = useMessages()
  const [replying, setReplying] = useState(false)
  const [replyBody, setReplyBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const directReplies = allComments.filter(c => c.parent_comment_id === comment.id)
  const { is_hidden: hidden } = comment
  const linked = comment.id === linkedId
  const commentRef = useRef(null)

  useEffect(() => {
    if (!linked) return
    // Images loading above move the comment, so scroll again until the reader takes over
    const observer = new ResizeObserver(() => commentRef.current.scrollIntoView({ block: 'center' }))
    observer.observe(document.body)
    const stop = () => observer.disconnect()
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    events.forEach(event => window.addEventListener(event, stop))
    return () => {
      stop()
      events.forEach(event => window.removeEventListener(event, stop))
    }
  }, [linked])

  async function handleReply(e) {
    e.preventDefault()
    if (!replyBody.trim()) return
    setSubmitting(true)
    try {
      await onReply(replyBody, comment.id)
      setReplyBody('')
      setReplying(false)
    } catch {
      showError("Your reply didn't send. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={`${depth > 0 ? 'ml-8 border-l border-purple-900/20 pl-4' : ''}`}>
      <div ref={commentRef} className={`py-3 ${linked ? 'my-2 px-3 bg-purple-500/15 rounded-lg' : ''}`}>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[#B68EDA] text-sm font-medium">
            {hidden ? 'Private account' : comment.display_name || comment.username}
          </span>
          <span className="text-zinc-600 text-xs">
            {new Date(comment.created_at).toLocaleDateString()}
          </span>
        </div>
        {hidden && <p className="text-zinc-600 text-sm italic">This comment is from a private account.</p>}
        {!hidden && <div className="text-zinc-300 text-sm">
          <PostText
            body={comment.body}
            noun="comment"
            canEdit={comment.user_id === user?.id}
            onSave={body => onEdit(comment.id, body)}
            onDelete={() => onDelete(comment)}
          />
        </div>}
        {user && depth < 3 && !hidden && (
          <button
            onClick={() => setReplying(!replying)}
            className="text-zinc-600 hover:text-zinc-400 text-xs mt-1"
          >
            Reply
          </button>
        )}

        {replying && (
          <form onSubmit={handleReply} className="flex gap-2 mt-2">
            <input
              value={replyBody}
              onChange={e => setReplyBody(e.target.value)}
              placeholder="Write a reply..."
              className="flex-1 px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-3 py-2 text-sm bg-purple-700 text-white rounded-lg hover:bg-purple-800 disabled:opacity-50"
            >
              Reply
            </button>
          </form>
        )}
      </div>

      {directReplies.map(reply => (
        <Comment
          key={reply.id}
          comment={reply}
          user={user}
          allComments={allComments}
          onReply={onReply}
          onEdit={onEdit}
          onDelete={onDelete}
          linkedId={linkedId}
          depth={depth + 1}
        />
      ))}
    </div>
  )
}

// Main guide page 
function Guide({ id, user, sqlUser }) {
  const { goToLogin } = useLogin()
  const { showError } = useMessages()
  const [searchParams] = useSearchParams()
  const [guide, setGuide] = useState(null)
  const [comments, setComments] = useState([])
  const [liked, setLiked] = useState(false)
  const [submittingLike, setSubmittingLike] = useState(false)
  const [commentBody, setCommentBody] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [loading, setLoading] = useState(true)
  const [activeChapter, setActiveChapter] = useState(0)

  useEffect(() => {
  async function load() {
    try {
      if (!id || id === 'undefined') return;
      const [guideData, commentsData] = await Promise.all([
        getGuide(id),
        getGuideComments(id),
      ])

     
      if (guideData) {
        guideData.like_count = Array.isArray(guideData.like_count)
          ? Number(guideData.like_count[0] || 0)
          : Number(guideData.like_count || 0);
          
        guideData.comment_count = Array.isArray(guideData.comment_count)
          ? Number(guideData.comment_count[0] || 0)
          : Number(guideData.comment_count || 0);
      }

      setGuide(guideData)
      setLiked(Boolean(guideData?.liked_by_me))
      setComments(commentsData)
      
    } catch (err) {
      console.error("Failed to load guide:", err);
    } finally {
      setLoading(false)
    }
  }
  load()
}, [id])

  async function handleLike() {
    if (!user) return goToLogin()
    setSubmittingLike(true)
    try {
      let currentCount = Array.isArray(guide.like_count) ? Number(guide.like_count[0]) : Number(guide.like_count);
      if (isNaN(currentCount)) currentCount = 0;

      if (liked) {
        await unlikeGuide(id);
        setLiked(false);
        setGuide(prev => ({ 
          ...prev, 
          like_count: Math.max(0, currentCount - 1) 
      }));
    } else {
      await likeGuide(id);
      setLiked(true);
      setGuide(prev => ({ 
        ...prev, 
        like_count: currentCount + 1 
      }));
    }
    } catch (err) {
      console.error(err)
    } finally {
      setSubmittingLike(false)
    }
  }

  async function addComment(body, parentId = null) {
    const { id: commentId } = await postGuideComment(id, body, parentId)
    setComments(prev => [...prev, {
      id: commentId,
      user_id: sqlUser.id,
      body: body.trim(),
      username: sqlUser.username,
      display_name: sqlUser.display_name,
      parent_comment_id: parentId,
      created_at: new Date().toISOString(),
    }])
  }

  async function editComment(commentId, body) {
    await updateGuideComment(commentId, body)
    setComments(prev => prev.map(c => (c.id === commentId ? { ...c, body } : c)))
  }

  // Answers to a deleted comment move up a level
  async function removeComment(comment) {
    await deleteGuideComment(comment.id)
    setComments(prev => prev
      .filter(c => c.id !== comment.id)
      .map(c => (c.parent_comment_id === comment.id ? { ...c, parent_comment_id: comment.parent_comment_id } : c)))
  }

  async function handleComment(e) {
    e.preventDefault()
    if (!commentBody.trim()) return
    setSubmittingComment(true)
    try {
      await addComment(commentBody)
      setCommentBody('')
    } catch {
      showError("Your comment didn't send. Please try again.")
    } finally {
      setSubmittingComment(false)
    }
  }

  if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
      Loading...
    </div>
  )

  if (!guide) return (
    <NotFound title="Guide not found" text="This guide doesn't exist or isn't public." user={user} sqlUser={sqlUser} />
  )

  const topLevelComments = comments.filter(c => !c.parent_comment_id)

  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">
    <Header user={user} sqlUser={sqlUser}/>
      <div className="max-w-6xl mx-auto px-6 py-8 flex gap-8">

        {/* Table of contents sidebar */}
        {guide.chapters?.length > 1 && (
          <aside className="hidden lg:block w-56 shrink-0">
            <div className="sticky top-8">
              <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">
                Chapters
              </h3>
              <nav className="space-y-1">
                {guide.chapters.map((chapter, i) => (
                  <button
                    key={chapter.id}
                    onClick={() => {
                      setActiveChapter(i)
                      document.getElementById(`chapter-${i}`).scrollIntoView({ behavior: 'smooth' })
                    }}
                    className={`w-full text-left text-sm px-3 py-2 rounded-lg transition-colors ${
                      activeChapter === i
                        ? 'bg-purple-900/30 text-[#B68EDA]'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {chapterName(chapter, i)}
                  </button>
                ))}
              </nav>
            </div>
          </aside>
        )}

        {/* Main content */}
        <div className="flex-1 min-w-0">

          {/* Guide header */}
          <div className="mb-8">
            <GuideIntro igdbId={guide.igdb_id} gameTitle={guide.game_title} title={guide.title} summary={guide.summary} />

            <div className="flex items-center gap-4 flex-wrap">
              <Link
                to={`/users/${guide.author_id}`}
                className="flex items-center gap-2"
              >
                {guide.avatar_url ? (
                  <img src={guide.avatar_url} className="w-7 h-7 rounded-full object-cover" alt={guide.username} />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-purple-900 flex items-center justify-center text-white text-xs font-bold">
                    {guide.username?.[0]?.toUpperCase()}
                  </div>
                )}
                <span className="text-[#B68EDA] text-sm hover:underline">
                  {guide.display_name || guide.username}
                </span>
              </Link>
              <span className="text-zinc-600 text-sm">
                {new Date(guide.created_at).toLocaleDateString()}
              </span>
              <span className="text-zinc-600 text-sm">
                {guide.view_count} views
              </span>

              {sqlUser && guide.author_id === sqlUser.id && (
                <Link
                  to={`/guides/${id}/edit`}
                  className="text-sm text-zinc-500 hover:text-zinc-300 border border-zinc-700 px-3 py-1 rounded-lg"
                >
                  Edit guide
                </Link>
              )}
            </div>
          </div>

          {/* Cover image */}
          {guide.cover_image_url && (
            <img
              src={guide.cover_image_url}
              alt={guide.title}
              className="w-full rounded-xl mb-8 max-h-64 object-cover"
            />
          )}

          {/* Chapters */}
          <GuideChapters chapters={guide.chapters} />

          {/* Like */}
          <div className="flex items-center gap-4 py-6 border-t border-purple-900/30 mt-8">
            <button
              onClick={handleLike}
              disabled={submittingLike}
              aria-pressed={liked}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors text-sm ${
                liked
                  ? 'bg-purple-900/30 border-purple-500 text-purple-300'
                  : 'border-zinc-700 text-zinc-400 hover:border-purple-500'
              }`}
            >
              ♥ {Number(guide.like_count || 0)} likes
            </button>
          </div>

          {/* Comments */}
          <div className="mt-8">
            <h3 className="text-lg font-semibold text-white mb-4">
              Comments ({comments.length})
            </h3>

            {!user && <LoginPrompt className="mb-6">to leave a comment.</LoginPrompt>}

            {sqlUser && (
              <form onSubmit={handleComment} className="flex gap-3 mb-6">
                <input
                  value={commentBody}
                  onChange={e => setCommentBody(e.target.value)}
                  placeholder="Leave a comment..."
                  className="flex-1 px-4 py-3 text-sm bg-[#160f20] border border-purple-900/30 rounded-xl text-zinc-200 focus:outline-none focus:border-purple-500"
                />
                <button
                  type="submit"
                  disabled={submittingComment}
                  className="px-4 py-3 text-sm bg-purple-700 text-white rounded-xl hover:bg-purple-800 disabled:opacity-50"
                >
                  Post
                </button>
              </form>
            )}

            <div className="divide-y divide-purple-900/20">
              {topLevelComments.length === 0 ? (
                <p className="text-zinc-600 text-sm py-4">No comments yet.</p>
              ) : (
                topLevelComments.map(comment => (
                  <Comment
                    key={comment.id}
                    comment={comment}
                    user={sqlUser}
                    allComments={comments}
                    onReply={addComment}
                    onEdit={editComment}
                    onDelete={removeComment}
                    linkedId={searchParams.get('comment')}
                    depth={0}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Starts fresh for each guide
function GuidePage(props) {
  const { id } = useParams()
  return <Guide key={id} id={id} {...props} />
}

export default GuidePage