import { useCallback, useState, useEffect, useRef } from 'react'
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
import ChapterEditor from './ChapterEditor'
import GrowingText from './GrowingText'
import { GuideChapters, GuideIntro } from './GuideContent'
import { hasContent, withWritingSpace } from './guideBlocks'
import useChapters from './useChapters'

const AUTOSAVE_MS = 2000
const RETRY_MS = 10000
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const TOOLBAR_BUTTON = 'px-3 sm:px-4 py-2 text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default'

const findImage = files => [...files].find(file => file.type.startsWith('image/'))

// Arrow keys, and Enter in titles, move between text boxes
function moveBetweenFields(e) {
  const field = e.target
  if (e.defaultPrevented || field.tagName !== 'TEXTAREA' || e.nativeEvent.isComposing) return
  const { selectionStart, selectionEnd, value } = field
  const isEnter = e.key === 'Enter' && field.dataset.enter === 'next'
  const goDown = isEnter || (e.key === 'ArrowDown' && selectionStart === value.length)
  const goUp = e.key === 'ArrowUp' && selectionEnd === 0
  if (e.shiftKey || (!goDown && !goUp)) return
  const fields = [...e.currentTarget.querySelectorAll('textarea[data-field]')]
  const next = fields[fields.indexOf(field) + (goDown ? 1 : -1)]
  if (isEnter || next) e.preventDefault()
  if (!next) return
  next.focus()
  const position = goDown ? 0 : next.value.length
  next.setSelectionRange(position, position)
}

function GuideEditor({ user, sqlUser }) {
  const { confirm, showMessage, showError } = useMessages()
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [igdbId, setIgdbId] = useState(searchParams.get('igdbId') || '')
  const [gameTitle, setGameTitle] = useState(searchParams.get('gameTitle') || '')
  const [gameCoverUrl, setGameCoverUrl] = useState(searchParams.get('gameCoverUrl') || '')
  const { chapters, actions } = useChapters()
  const [visibility, setVisibility] = useState('draft')
  const [guideId, setGuideId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  // Saving, publishing or unpublishing from a button
  const [busy, setBusy] = useState(false)
  // Ids of the image blocks being uploaded
  const [uploads, setUploads] = useState([])
  const [previewing, setPreviewing] = useState(false)
  const [loading, setLoading] = useState(Boolean(id))
  const [viewing, setViewing] = useState(false)
  // What the server has
  const [saved, setSaved] = useState({ title, summary, igdbId, chapters })
  // Saves run one at a time
  const lastSave = useRef(Promise.resolve())
  const guideIdRef = useRef(null)
  const fieldsRef = useRef(null)

  const isPublished = visibility === 'public'
  // The game is fixed once saved or when opened from a game page
  const canChangeGame = !guideId && !searchParams.get('igdbId')
  const hasChanges = title !== saved.title
    || summary !== saved.summary
    || igdbId !== saved.igdbId
    || JSON.stringify(chapters) !== JSON.stringify(saved.chapters)
  const isUploading = uploads.length > 0
  const isWritten = chapters.some(chapter => chapter.blocks.some(hasContent))
  const missing = !igdbId ? 'Choose a game' : !title.trim() ? 'Add a title' : null
  // Changes to a published guide wait for the Update button
  const canAutosave = hasChanges && !missing && !isPublished && (Boolean(guideId) || isWritten)

  // A new guide moves to its edit page after saving
  const leaveWarning = useLeaveWarning(
    hasChanges || isUploading,
    `/guides/${guideId}/edit`,
    canAutosave && !isUploading ? () => save() : undefined
  )

  useEffect(() => {
    if (!id || id === guideIdRef.current) return
    getGuide(id).then(guide => {
      const loaded = withWritingSpace(guide.chapters)
      guideIdRef.current = id
      setGuideId(id)
      setTitle(guide.title)
      setSummary(guide.summary || '')
      setIgdbId(guide.igdb_id)
      setGameTitle(guide.game_title)
      setGameCoverUrl(guide.game_cover_url || '')
      setVisibility(guide.visibility)
      actions.load(loaded)
      setSaved({ title: guide.title, summary: guide.summary || '', igdbId: guide.igdb_id, chapters: loaded })
      setLoading(false)
    }).catch(() => navigate(`/guides/${id}`, { replace: true }))
  }, [id, actions, navigate])

  // Resolves to whether it worked
  function save(newVisibility = 'draft') {
    const content = { title, summary, igdbId, chapters }
    async function run() {
      setSaving(true)
      try {
        if (!guideIdRef.current) {
          const { id: newId } = await createGuide({
            igdbId, gameTitle, gameCoverUrl, title, summary, visibility: 'draft',
          })
          guideIdRef.current = newId
          setGuideId(newId)
        }
        await saveGuideContent(guideIdRef.current, chapters)
        await updateGuide(guideIdRef.current, { title, summary, visibility: newVisibility })
        setSaved(content)
        setVisibility(newVisibility)
        setSaveFailed(false)
        return true
      } catch {
        setSaveFailed(true)
        return false
      } finally {
        setSaving(false)
      }
    }
    lastSave.current = lastSave.current.then(run)
    return lastSave.current
  }

  // Save drafts after a short pause in typing
  useEffect(() => {
    if (!canAutosave || saving || busy) return
    const timer = setTimeout(() => save(), saveFailed ? RETRY_MS : AUTOSAVE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, summary, chapters, canAutosave, saving, busy, saveFailed])

  const { isLeaving } = leaveWarning
  useEffect(() => {
    if (guideId && !id && !isLeaving) navigate(`/guides/${guideId}/edit`, { replace: true })
  }, [guideId, id, isLeaving, navigate])

  // Open the guide once publishing has finished
  useEffect(() => {
    if (viewing && !hasChanges) navigate(`/guides/${guideId}`, { replace: true })
  }, [viewing, hasChanges, guideId, navigate])

  function focusField(name) {
    fieldsRef.current?.querySelector(name)?.focus()
  }

  function selectGame(game) {
    setIgdbId(game.igdb_id)
    setGameTitle(game.title)
    setGameCoverUrl(game.cover_url || '')
    focusField('[data-field="title"]')
  }

  async function handlePublish() {
    if (missing || !isWritten) {
      showError(missing ? `${missing} before publishing.` : 'Write something before publishing.')
      setPreviewing(false)
      if (missing) requestAnimationFrame(() => focusField(igdbId ? '[data-field="title"]' : '#game-search'))
      return
    }
    setBusy(true)
    const isSaved = await save('public')
    setBusy(false)
    if (!isSaved) return showError(`Your guide wasn't ${isPublished ? 'updated' : 'published'}. Please try again.`)
    showMessage(isPublished ? 'Guide updated' : 'Guide published')
    if (!isPublished) setViewing(true)
  }

  async function handleUnpublish() {
    if (!(await confirm(UNPUBLISH_QUESTION))) return
    setBusy(true)
    try {
      await unpublishGuide(guideId)
      setVisibility('draft')
      showMessage('Guide moved to your drafts')
    } catch {
      showError("The guide wasn't unpublished. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  const handleUpload = useCallback(async (blockId, file) => {
    if (!IMAGE_TYPES.includes(file.type)) return showError('Choose a JPEG, PNG, WebP or GIF image.')
    setUploads(prev => [...prev, blockId])
    try {
      actions.update(blockId, { url: await uploadImage(file, 'review') })
    } catch {
      showError("The image didn't upload. Please try again.")
    } finally {
      setUploads(prev => prev.filter(uploading => uploading !== blockId))
    }
  }, [actions, showError])

  // Dropped and pasted images go into the image block they land on, or below any other block
  function addImage(target, file) {
    const blockId = target.closest('[data-block]')?.dataset.block || chapters.at(-1).blocks.at(-1).id
    const block = chapters.flatMap(chapter => chapter.blocks).find(b => b.id === blockId)
    const fillsBlock = block.type === 'image' && !block.url && !uploads.includes(blockId)
    handleUpload(fillsBlock ? blockId : actions.addImage(blockId), file)
  }

  function handleDrop(e) {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    const file = findImage(e.dataTransfer.files)
    if (file) addImage(e.target, file)
    else showError('Only images can be dropped here.')
  }

  function handlePaste(e) {
    const file = findImage(e.clipboardData.files)
    // Copied text can come with a picture of itself
    if (!file || e.clipboardData.types.includes('text/plain')) return
    e.preventDefault()
    addImage(e.target, file)
  }

  function handleDeleteBlock(block) {
    const undo = actions.remove(block.id)
    if (hasContent(block) && block.type !== 'divider') showMessage('Deleted', undo)
  }

  async function handleDeleteChapter(chapter, index) {
    if (chapter.blocks.some(hasContent)) {
      const confirmed = await confirm({
        title: `Delete ${chapter.title?.trim() || `Chapter ${index + 1}`}?`,
        text: 'Everything in this chapter will be deleted too.',
        button: 'Delete',
      })
      if (!confirmed) return
    }
    actions.removeChapter(chapter.id)
  }

  function getStatus() {
    if (isUploading) return 'Uploading image…'
    if (saving) return 'Saving…'
    if (saveFailed && hasChanges) return isPublished ? "Couldn't save" : "Couldn't save. Trying again…"
    if (isPublished) return hasChanges ? 'Changes not live yet' : ''
    if (hasChanges && missing) return `${missing} to save`
    if (hasChanges) return isWritten || guideId ? 'Saving soon…' : ''
    return guideId ? 'Saved' : ''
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
      <div className="sticky top-0 z-20 bg-[#160f20] border-b border-purple-900/30 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate(-1)}
            className="text-zinc-500 hover:text-zinc-300 text-sm cursor-pointer"
          >
            ← Back
          </button>
          <span className={`text-xs px-2 py-1 rounded-full ${
            isPublished
              ? 'bg-green-900/30 text-green-400'
              : 'bg-zinc-800 text-zinc-400'
          }`}>
            {isPublished ? 'Published' : 'Draft'}
          </span>
          <span className="text-zinc-500 text-xs">{getStatus()}</span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={() => setPreviewing(!previewing)}
            aria-pressed={previewing}
            className={`${TOOLBAR_BUTTON} text-zinc-300 bg-zinc-800 hover:bg-zinc-700`}
          >
            {previewing ? 'Keep editing' : 'Preview'}
          </button>
          {isPublished && (
            <button
              onClick={handleUnpublish}
              disabled={busy}
              className={`${TOOLBAR_BUTTON} text-zinc-300 bg-zinc-800 hover:bg-zinc-700`}
            >
              Unpublish
            </button>
          )}
          <button
            onClick={handlePublish}
            disabled={busy || isUploading || (isPublished && !hasChanges)}
            className={`${TOOLBAR_BUTTON} text-white bg-purple-700 enabled:hover:bg-purple-800`}
          >
            {isPublished ? 'Update' : 'Publish'}
          </button>
        </div>
      </div>

      {previewing ? (
        <div className="max-w-3xl mx-auto px-6 py-8">
          <div className="mb-8">
            <GuideIntro
              igdbId={igdbId}
              gameTitle={gameTitle || 'No game chosen'}
              title={title.trim() || 'Untitled guide'}
              summary={summary}
            />
          </div>
          {isWritten
            ? <GuideChapters chapters={chapters} />
            : <p className="text-zinc-500">Nothing written yet.</p>}
        </div>
      ) : (
        <div
          ref={fieldsRef}
          onKeyDown={moveBetweenFields}
          onDragOver={e => {
            if (e.dataTransfer.types.includes('Files')) e.preventDefault()
          }}
          onDrop={handleDrop}
          onPaste={handlePaste}
          className="max-w-3xl mx-auto px-3 sm:px-6 py-8"
        >
          {/* Lines up with the text below */}
          <div className="mx-8 sm:mx-9 mb-10">
            {!igdbId ? (
              <div className="mb-6">
                <GamePicker label="Which game is this guide for?" onSelect={selectGame} />
              </div>
            ) : (
              <div className="flex items-center gap-3 mb-4 text-sm text-zinc-500">
                {gameCoverUrl && (
                  <img src={gameCoverUrl} className="w-8 h-10 object-cover rounded" alt="" />
                )}
                <span>Guide for <span className="text-[#B68EDA]">{gameTitle}</span></span>
                {canChangeGame && (
                  <button
                    type="button"
                    onClick={() => setIgdbId('')}
                    className="text-xs text-zinc-500 hover:text-[#B68EDA] underline transition-colors cursor-pointer"
                  >
                    Change
                  </button>
                )}
              </div>
            )}
            <GrowingText
              value={title}
              onChange={e => setTitle(e.target.value.replace(/\n/g, ' '))}
              data-field="title"
              data-enter="next"
              maxLength={255}
              aria-label="Guide title"
              placeholder="Guide title"
              className="mb-3 text-3xl font-bold text-white"
            />
            <GrowingText
              value={summary}
              onChange={e => setSummary(e.target.value)}
              data-field="summary"
              data-enter="next"
              maxLength={500}
              aria-label="Summary"
              placeholder="What will this guide help people with? (optional)"
              className="text-lg leading-relaxed text-zinc-400"
            />
          </div>

          {chapters.map((chapter, i) => (
            <ChapterEditor
              key={chapter.id}
              chapter={chapter}
              index={i}
              chapterCount={chapters.length}
              uploads={uploads}
              onUpload={handleUpload}
              onDeleteBlock={handleDeleteBlock}
              onDeleteChapter={handleDeleteChapter}
              actions={actions}
            />
          ))}

          <button
            type="button"
            onClick={actions.addChapter}
            className="w-full py-4 border-2 border-dashed border-purple-900/40 rounded-xl text-zinc-500 hover:border-purple-500 hover:text-[#B68EDA] transition-colors text-sm cursor-pointer"
          >
            + Add chapter
          </button>
        </div>
      )}
    </div>
  )
}

export default GuideEditor
