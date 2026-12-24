import { useState, useEffect, /*useCallback,*/ useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import Header from '../../components/header/header'
import GamePicker from '../../components/GamePicker'
import LeaveDialog from '../../components/LeaveDialog'
import { useMessages } from '../../components/messagesContext'
import { UNPUBLISH_QUESTION } from '../../components/unpublishQuestion'
import useLeaveWarning from '../../components/useLeaveWarning'
import {
  getGuide,
  createGuide,
  updateGuide,
  unpublishGuide,
  saveGuideContent,
  uploadImage,
} from '../../api'

// Block type definitions 
const BLOCK_TYPES = [
  { type: 'paragraph', label: 'Paragraph', icon: '¶' },
  { type: 'heading', label: 'Heading', icon: 'H' },
  { type: 'image', label: 'Image', icon: '' },
  { type: 'video', label: 'Video', icon: '' },
  { type: 'tip', label: 'Tip / Note', icon: '' },
  { type: 'ordered_list', label: 'Numbered list', icon: '1.' },
  { type: 'unordered_list', label: 'Bullet list', icon: '•' },
  { type: 'divider', label: 'Divider', icon: '—' },
]

const SAVE_FAILED = "Your guide didn't save. Please try again."

const CALLOUT_VARIANTS = ['tip', 'warning', 'note', 'important']

function generateId() {
  return Math.random().toString(36).substring(2, 10)
}

function parseVideoUrl(url) {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/)
  if (yt) return { source: 'youtube', videoId: yt[1] }
  const twitch = url.match(/twitch\.tv\/\w+\/clip\/([^?\s]+)/)
  if (twitch) return { source: 'twitch', videoId: twitch[1] }
  const streamable = url.match(/streamable\.com\/([^?\s]+)/)
  if (streamable) return { source: 'streamable', videoId: streamable[1] }
  return null
}

// Individual block editors 
function BlockEditor({ block, onChange, onDelete, onMoveUp, onMoveDown }) {
  const { showError } = useMessages()
  const [videoUrl, setVideoUrl] = useState('')
  const [videoError, setVideoError] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

  function update(changes) {
    onChange({ ...block, ...changes })
  }

  async function handleImageUpload(e) {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadImage(file, 'review')
      await new Promise(r => setTimeout(r, 2000))
      update({ url })
    } catch {
      showError("The image didn't upload. Please try again.")
    } finally {
      setUploading(false)
    }
  }

  function handleVideoUrl() {
    const parsed = parseVideoUrl(videoUrl)
    if (!parsed) {
      setVideoError('Paste a YouTube, Twitch clip, or Streamable URL')
      return
    }
    setVideoError('')
    update({ source: parsed.source, videoId: parsed.videoId })
  }

  const baseInput = "w-full px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"

  return (
    <div className="group relative bg-[#1a1025] border border-purple-900/20 rounded-xl p-4 hover:border-purple-900/40">

      {/* Block controls */}
      <div className="absolute right-3 top-3 hidden group-hover:flex items-center gap-1">
        <button onClick={onMoveUp} className="text-zinc-600 hover:text-zinc-400 text-xs px-1">↑</button>
        <button onClick={onMoveDown} className="text-zinc-600 hover:text-zinc-400 text-xs px-1">↓</button>
        <button onClick={onDelete} className="text-zinc-600 hover:text-red-400 text-xs px-1 ml-1">×</button>
      </div>

      {/* Paragraph */}
      {block.type === 'paragraph' && (
        <textarea
          value={block.content || ''}
          onChange={e => update({ content: e.target.value })}
          placeholder="Write something..."
          rows={3}
          className={`${baseInput} resize-none`}
        />
      )}

      {/* Heading */}
      {block.type === 'heading' && (
        <div className="flex gap-2">
          <select
            value={block.level || 2}
            onChange={e => update({ level: parseInt(e.target.value) })}
            className="px-2 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-400 focus:outline-none"
          >
            <option value={2}>H2</option>
            <option value={3}>H3</option>
          </select>
          <input
            value={block.content || ''}
            onChange={e => update({ content: e.target.value })}
            placeholder="Heading text..."
            className={baseInput}
          />
        </div>
      )}

      {/* Image */}
      {block.type === 'image' && (
        <div className="space-y-2">
          {block.url ? (
            <div className="relative">
              <img src={block.url} alt={block.caption || ''} className="w-full rounded-lg max-h-80 object-cover" />
              <button
                onClick={() => update({ url: null })}
                className="absolute top-2 right-2 bg-red-900/80 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs"
              >×</button>
            </div>
          ) : (
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-zinc-700 rounded-lg p-8 text-center cursor-pointer hover:border-purple-500 transition-colors"
            >
              <p className="text-zinc-500 text-sm">
                {uploading ? 'Uploading...' : 'Click to upload image'}
              </p>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          <input
            value={block.caption || ''}
            onChange={e => update({ caption: e.target.value })}
            placeholder="Caption (optional)"
            className={baseInput}
          />
        </div>
      )}

      {/* Video */}
      {block.type === 'video' && (
        <div className="space-y-2">
          {block.videoId ? (
            <div className="space-y-2">
              <div className="relative aspect-video rounded-lg overflow-hidden bg-black">
                {block.source === 'youtube' && (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${block.videoId}`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                )}
                {block.source === 'twitch' && (
                  <iframe
                    src={`https://clips.twitch.tv/embed?clip=${block.videoId}&parent=${window.location.hostname}`}
                    className="w-full h-full"
                    allowFullScreen
                  />
                )}
                {block.source === 'streamable' && (
                  <iframe
                    src={`https://streamable.com/e/${block.videoId}`}
                    className="w-full h-full"
                    allowFullScreen
                  />
                )}
              </div>
              <button
                onClick={() => update({ videoId: null, source: null })}
                className="text-xs text-zinc-500 hover:text-red-400"
              >
                Remove video
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                value={videoUrl}
                onChange={e => setVideoUrl(e.target.value)}
                placeholder="Paste YouTube, Twitch clip, or Streamable URL..."
                className={baseInput}
              />
              <button
                onClick={handleVideoUrl}
                className="px-3 py-2 text-sm bg-purple-700 text-white rounded-lg hover:bg-purple-800 shrink-0"
              >
                Embed
              </button>
            </div>
          )}
          {videoError && <p className="text-red-400 text-xs">{videoError}</p>}
          <input
            value={block.caption || ''}
            onChange={e => update({ caption: e.target.value })}
            placeholder="Caption (optional)"
            className={baseInput}
          />
        </div>
      )}

      {/* Tip / callout */}
      {block.type === 'tip' && (
        <div className="space-y-2">
          <select
            value={block.variant || 'tip'}
            onChange={e => update({ variant: e.target.value })}
            className="px-2 py-1 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-400 focus:outline-none"
          >
            {CALLOUT_VARIANTS.map(v => (
              <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>
            ))}
          </select>
          <textarea
            value={block.content || ''}
            onChange={e => update({ content: e.target.value })}
            placeholder="Tip content..."
            rows={2}
            className={`${baseInput} resize-none`}
          />
        </div>
      )}

      {/* Lists */}
      {(block.type === 'ordered_list' || block.type === 'unordered_list') && (
        <div className="space-y-1">
          {(block.items || ['']).map((item, i) => (
            <div key={i} className="flex gap-2 items-center">
              <span className="text-zinc-600 text-sm w-5 shrink-0">
                {block.type === 'ordered_list' ? `${i + 1}.` : '•'}
              </span>
              <input
                value={item}
                onChange={e => {
                  const items = [...(block.items || [''])]
                  items[i] = e.target.value
                  update({ items })
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    const items = [...(block.items || [''])]
                    items.splice(i + 1, 0, '')
                    update({ items })
                  }
                  if (e.key === 'Backspace' && item === '' && block.items?.length > 1) {
                    const items = [...(block.items || [''])]
                    items.splice(i, 1)
                    update({ items })
                  }
                }}
                placeholder={`Item ${i + 1}`}
                className={baseInput}
              />
            </div>
          ))}
          <button
            onClick={() => update({ items: [...(block.items || ['']), ''] })}
            className="text-xs text-zinc-600 hover:text-zinc-400 mt-1"
          >
            + Add item
          </button>
        </div>
      )}

      {/* Divider */}
      {block.type === 'divider' && (
        <div className="flex items-center gap-3">
          <hr className="flex-1 border-purple-900/40" />
          <span className="text-zinc-700 text-xs">divider</span>
          <hr className="flex-1 border-purple-900/40" />
        </div>
      )}
    </div>
  )
}

// Chapter editor 
function ChapterEditor({ chapter, onChange, onDelete, onMoveUp, onMoveDown }) {
  function updateBlock(index, newBlock) {
    const blocks = [...chapter.blocks]
    blocks[index] = newBlock
    onChange({ ...chapter, blocks })
  }

  function deleteBlock(index) {
    const blocks = chapter.blocks.filter((_, i) => i !== index)
    onChange({ ...chapter, blocks })
  }

  function moveBlock(index, direction) {
    const blocks = [...chapter.blocks]
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= blocks.length) return
    ;[blocks[index], blocks[targetIndex]] = [blocks[targetIndex], blocks[index]]
    onChange({ ...chapter, blocks })
  }

  function addBlock(type) {
    const newBlock = { id: generateId(), type, content: '' }
    if (type === 'heading') newBlock.level = 2
    if (type === 'tip') newBlock.variant = 'tip'
    if (type === 'ordered_list' || type === 'unordered_list') newBlock.items = ['']
    onChange({ ...chapter, blocks: [...chapter.blocks, newBlock] })
  }

  return (
    <div className="border border-purple-900/30 rounded-xl overflow-hidden mb-6">

      {/* Chapter header */}
      <div className="bg-[#160f20] px-4 py-3 flex items-center gap-3">
        <span className="text-zinc-600 text-xs">Chapter</span>
        <input
          value={chapter.title}
          onChange={e => onChange({ ...chapter, title: e.target.value })}
          placeholder="Chapter title..."
          className="flex-1 bg-transparent text-white font-semibold focus:outline-none placeholder-zinc-700"
        />
        <div className="flex items-center gap-1">
          <button onClick={onMoveUp} className="text-zinc-600 hover:text-zinc-400 text-xs px-1">↑</button>
          <button onClick={onMoveDown} className="text-zinc-600 hover:text-zinc-400 text-xs px-1">↓</button>
          <button onClick={onDelete} className="text-zinc-600 hover:text-red-400 text-xs px-2 ml-1">Delete chapter</button>
        </div>
      </div>

      {/* Blocks */}
      <div className="p-4 space-y-3 bg-[#0e0a15]">
        {chapter.blocks.map((block, i) => (
          <BlockEditor
            key={block.id}
            block={block}
            onChange={b => updateBlock(i, b)}
            onDelete={() => deleteBlock(i)}
            onMoveUp={() => moveBlock(i, -1)}
            onMoveDown={() => moveBlock(i, 1)}
          />
        ))}

        {/* Add block menu */}
        <div className="flex flex-wrap gap-2 pt-2">
          {BLOCK_TYPES.map(bt => (
            <button
              key={bt.type}
              onClick={() => addBlock(bt.type)}
              className="text-xs px-3 py-1.5 bg-zinc-800 border border-zinc-700 text-zinc-400 rounded-lg hover:border-purple-500 hover:text-[#B68EDA] transition-colors"
            >
              {bt.icon} {bt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// Main editor 
function GuideEditor( {user, sqlUser}) {
  const { confirm, showMessage, showError } = useMessages()
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isNew = !id

  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [igdbId, setIgdbId] = useState(searchParams.get('igdbId') || '')
  const [gameTitle, setGameTitle] = useState(searchParams.get('gameTitle') || '')
  const [gameCoverUrl, setGameCoverUrl] = useState(searchParams.get('gameCoverUrl') || '')
  const [chapters, setChapters] = useState([])
  const [visibility, setVisibility] = useState('draft')
  const [guideId, setGuideId] = useState(id || null)
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)
  const [loading, setLoading] = useState(!isNew)
  // What the server has
  const [saved, setSaved] = useState({ title, summary, igdbId, chapters })
  const autoSaveRef = useRef(null)
  // The game is fixed once saved or when opened from a game page
  const canChangeGame = !guideId && !searchParams.get('igdbId')

  const isPublished = visibility === 'public'
  const hasChanges = title !== saved.title
    || summary !== saved.summary
    || igdbId !== saved.igdbId
    || JSON.stringify(chapters) !== JSON.stringify(saved.chapters)
  // A new guide moves to its edit page after saving
  const leaveWarning = useLeaveWarning(hasChanges, `/guides/${guideId}/edit`)

  useEffect(() => {
    if (!isNew) {
      getGuide(id).then(guide => {
        setTitle(guide.title)
        setSummary(guide.summary || '')
        setIgdbId(guide.igdb_id)
        setGameTitle(guide.game_title)
        setGameCoverUrl(guide.game_cover_url || '')
        setVisibility(guide.visibility)
        setChapters(guide.chapters || [])
        setSaved({
          title: guide.title,
          summary: guide.summary || '',
          igdbId: guide.igdb_id,
          chapters: guide.chapters || [],
        })
        setLoading(false)
      }).catch(() => navigate(`/guides/${id}`, { replace: true }))
    }
  }, [id])

  // autosave every 30 seconds
  async function handleSaveContent(silent = false) {
    if (!guideId) return
    if (!silent) setSaving(true)
    try {
      await saveGuideContent(guideId, chapters)
      setSaved(prev => ({ ...prev, chapters }))
      setLastSaved(new Date())
    } catch {
      if (!silent) showError(SAVE_FAILED)
    } finally {
      if (!silent) setSaving(false)
    }
  }

  useEffect(() => {
    if (!guideId) return
    clearTimeout(autoSaveRef.current)
    autoSaveRef.current = setTimeout(() => {
      handleSaveContent(true)
    }, 30000)
    return () => clearTimeout(autoSaveRef.current)
  }, [chapters, guideId])

  

  function selectGame(game) {
    setIgdbId(game.igdb_id)
    setGameTitle(game.title)
    setGameCoverUrl(game.cover_url || '')
  }

  async function handleCreate() {
    if (!title.trim() || !igdbId) {
      showError('Please enter a title and choose a game.')
      return
    }
    setSaving(true)
    try {
      const { id: newId } = await createGuide({
        igdbId,
        gameTitle,
        gameCoverUrl,
        title,
        summary,
        visibility: 'draft',
      })
      setGuideId(newId)
      setSaved(prev => ({ ...prev, title, summary, igdbId }))
      await saveGuideContent(newId, chapters)
      setSaved(prev => ({ ...prev, chapters }))
      navigate(`/guides/${newId}/edit`, { replace: true })
    } catch {
      showError(SAVE_FAILED)
    } finally {
      setSaving(false)
    }
  }

  async function handlePublish() {
    if (!guideId) return
    setSaving(true)
    try {
      await saveGuideContent(guideId, chapters)
      setSaved(prev => ({ ...prev, chapters }))
      await updateGuide(guideId, { title, summary, visibility: 'public' })
      setSaved(prev => ({ ...prev, title, summary }))
      setVisibility('public')
      setLastSaved(new Date())
      showMessage(isPublished ? 'Guide updated' : 'Guide published')
    } catch {
      showError(SAVE_FAILED)
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveDraft() {
    if (!guideId) {
      await handleCreate()
      return
    }
    setSaving(true)
    try {
      await updateGuide(guideId, { title, summary, visibility: 'draft' })
      setSaved(prev => ({ ...prev, title, summary }))
      await saveGuideContent(guideId, chapters)
      setSaved(prev => ({ ...prev, chapters }))
      setLastSaved(new Date())
    } catch {
      showError(SAVE_FAILED)
    } finally {
      setSaving(false)
    }
  }

  async function handleUnpublish() {
    if (!(await confirm(UNPUBLISH_QUESTION))) return
    setSaving(true)
    try {
      await unpublishGuide(guideId)
      setVisibility('draft')
      showMessage('Guide moved to your drafts')
    } catch {
      showError("The guide wasn't unpublished. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  function addChapter() {
    setChapters(prev => [...prev, {
      id: generateId(),
      title: `Chapter ${prev.length + 1}`,
      blocks: [],
    }])
  }

  function updateChapter(index, chapter) {
    setChapters(prev => prev.map((c, i) => i === index ? chapter : c))
  }

  async function deleteChapter(index) {
    const { id: chapterId, title: chapterTitle } = chapters[index]
    const confirmed = await confirm({ title: `Delete ${chapterTitle || 'this chapter'}?`, button: 'Delete' })
    if (!confirmed) return
    setChapters(prev => prev.filter(c => c.id !== chapterId))
  }

  function moveChapter(index, direction) {
    const target = index + direction
    if (target < 0 || target >= chapters.length) return
    const next = [...chapters]
    ;[next[index], next[target]] = [next[target], next[index]]
    setChapters(next)
  }

  if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
      Loading...
    </div>
  )

  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">
      <Header user={user} sqlUser={sqlUser} hideSearch confirmLogout={leaveWarning.confirmLogout} />
      {leaveWarning.isAsking && (
        <LeaveDialog onStay={leaveWarning.stay} onLeave={leaveWarning.leave} />
      )}
      {/* Toolbar */}
      <div className="sticky top-0 z-20 bg-[#160f20] border-b border-purple-900/30 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="text-zinc-500 hover:text-zinc-300 text-sm"
          >
            ← Back
          </button>
          <span className={`text-xs px-2 py-1 rounded-full ${
            isPublished
              ? 'bg-green-900/30 text-green-400'
              : 'bg-zinc-800 text-zinc-500'
          }`}>
            {isPublished ? 'Published' : 'Draft'}
          </span>
          {lastSaved && (
            <span className="text-zinc-600 text-xs">
              Saved {lastSaved.toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={isPublished ? handleUnpublish : handleSaveDraft}
            disabled={saving}
            className="px-4 py-2 text-sm text-zinc-300 bg-zinc-800 rounded-lg hover:bg-zinc-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : isPublished ? 'Unpublish' : 'Save draft'}
          </button>
          <button
            onClick={handlePublish}
            disabled={saving || !guideId}
            className="px-4 py-2 text-sm text-white bg-purple-700 rounded-lg hover:bg-purple-800 disabled:opacity-50"
          >
            {isPublished ? 'Update' : 'Publish'}
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8">

        {/* Guide metadata */}
        <div className="space-y-4 mb-8">
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Guide title..."
            className="w-full bg-transparent text-3xl font-bold text-white placeholder-zinc-700 focus:outline-none border-b border-transparent focus:border-purple-500 pb-2 transition-colors"
          />
          <textarea
            value={summary}
            onChange={e => setSummary(e.target.value)}
            placeholder="Brief summary of this guide..."
            rows={2}
            className="w-full px-0 py-1 bg-transparent text-zinc-400 placeholder-zinc-700 focus:outline-none resize-none text-sm"
          />

          {/* Game selector */}
          {!igdbId ? (
            <GamePicker onSelect={selectGame} />
          ) : (
            <div className="flex items-center gap-3 text-sm text-zinc-500">
              {gameCoverUrl && (
                <img src={gameCoverUrl} className="w-8 h-10 object-cover rounded" alt={gameTitle} />
              )}
              <span>Guide for <span className="text-[#B68EDA]">{gameTitle}</span></span>
              {canChangeGame && (
                <button
                  type="button"
                  onClick={() => setIgdbId('')}
                  className="text-xs text-zinc-500 hover:text-[#B68EDA] underline transition-colors"
                >
                  Change
                </button>
              )}
            </div>
          )}
        </div>

        {/* Chapters */}
        {chapters.map((chapter, i) => (
          <ChapterEditor
            key={chapter.id}
            chapter={chapter}
            onChange={c => updateChapter(i, c)}
            onDelete={() => deleteChapter(i)}
            onMoveUp={() => moveChapter(i, -1)}
            onMoveDown={() => moveChapter(i, 1)}
          />
        ))}

        <button
          onClick={addChapter}
          className="w-full py-4 border-2 border-dashed border-purple-900/30 rounded-xl text-zinc-600 hover:border-purple-500 hover:text-[#B68EDA] transition-colors text-sm"
        >
          + Add Chapter
        </button>
      </div>
    </div>
  )
}

export default GuideEditor