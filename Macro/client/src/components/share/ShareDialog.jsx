import { useEffect, useRef, useState } from 'react'
import Dialog from '../Dialog'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawProfileCard,
  drawReviewCard,
  drawTopRatedCard,
  getTopRated,
} from './cards'

const BUTTON = 'px-3 py-2 text-sm whitespace-nowrap rounded-lg disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-default'
const MAIN_BUTTON = `${BUTTON} text-white bg-purple-700 hover:bg-purple-800`
const OTHER_BUTTON = `${BUTTON} text-zinc-300 bg-zinc-800 hover:bg-zinc-700`

const toBlob = canvas =>
  new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png')
  )

// Makes pictures of a user's games and reviews to post elsewhere
function ShareDialog({ user, catalog = [], reviews, reviewId, onClose }) {
  const [card, setCard] = useState(reviewId ? 'review' : 'profile')
  const [pickedId, setPickedId] = useState(reviewId || reviews[0]?.id)
  const [pictures, setPictures] = useState({})
  const [failedKey, setFailedKey] = useState(null)
  const [message, setMessage] = useState('')
  const urls = useRef([])

  const cards = [
    { value: 'profile', label: 'Profile' },
    getTopRated(reviews).length > 0 && { value: 'top', label: 'Top rated' },
    reviews.length > 0 && { value: 'review', label: 'Review' },
  ].filter(Boolean)

  const key = card === 'review' ? pickedId : card
  const picture = pictures[key]
  const failed = failedKey === key
  const isEmpty = catalog.length === 0 && reviews.length === 0

  useEffect(() => {
    if (picture || failed || isEmpty) return
    let ignore = false

    async function draw() {
      const review = reviews.find(r => r.id === pickedId)
      try {
        const canvas = await (
          card === 'profile' ? drawProfileCard({ user, catalog, reviews })
            : card === 'top' ? drawTopRatedCard({ user, reviews })
              : drawReviewCard({ user, review })
        )
        const blob = await toBlob(canvas)
        if (ignore) return
        const url = URL.createObjectURL(blob)
        urls.current.push(url)
        setPictures(prev => ({ ...prev, [key]: { url, file: new File([blob], `macro-${user.username}-${card}.png`, { type: 'image/png' }) } }))
      } catch (err) {
        console.error('Could not make the picture:', err)
        if (!ignore) setFailedKey(key)
      }
    }
    draw()
    return () => { ignore = true }
  }, [picture, failed, isEmpty, card, key, pickedId, user, catalog, reviews])

  useEffect(() => {
    const made = urls.current
    return () => made.forEach(url => URL.revokeObjectURL(url))
  }, [])

  function choose(change) {
    setMessage('')
    setFailedKey(null)
    change()
  }

  async function handleShare() {
    setMessage('')
    try {
      await navigator.share({ files: [picture.file] })
    } catch (err) {
      if (err.name !== 'AbortError') setMessage("That didn't work. Try downloading it instead.")
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture.file })])
      setMessage('Copied. You can paste it into a post or chat.')
    } catch {
      setMessage("That didn't work. Try downloading it instead.")
    }
  }

  const canShare = Boolean(picture && navigator.canShare?.({ files: [picture.file] }))
  const canCopy = Boolean(navigator.clipboard?.write && window.ClipboardItem)

  return (
    <Dialog title={reviewId ? 'Share your review' : 'Share your Macro'} onClose={onClose}>
      {isEmpty ? (
        <p className="mb-6 text-sm text-zinc-400">
          Add a game to your catalog or write a review first, then come back to share it.
        </p>
      ) : (
        <>
          {!reviewId && (
            <div className="flex gap-1 mb-4 p-1 bg-[#0e0a15] rounded-lg">
              {cards.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={card === value}
                  onClick={() => choose(() => setCard(value))}
                  className={`flex-1 px-2 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                    card === value ? 'bg-purple-700 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {!reviewId && card === 'review' && (
            <select
              aria-label="Review to share"
              value={pickedId}
              onChange={e => choose(() => setPickedId(e.target.value))}
              className="w-full mb-4 px-3 py-2 text-sm bg-[#0e0a15] border border-purple-900/40 rounded-lg text-white focus:outline-none focus:border-purple-500 transition-colors"
            >
              {reviews.map(review => (
                <option key={review.id} value={review.id}>
                  {review.title || 'Untitled game'}{review.rating ? ` (${review.rating}/10)` : ''}
                </option>
              ))}
            </select>
          )}

          <div
            className="mx-auto max-w-full max-h-[50vh] flex items-center justify-center overflow-hidden rounded-xl bg-[#0e0a15]"
            style={{ aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` }}
          >
            {picture ? (
              <img src={picture.url} alt="Your picture to share" className="w-full h-full" />
            ) : failed ? (
              <button
                type="button"
                onClick={() => setFailedKey(null)}
                className="p-4 text-sm text-zinc-400 hover:text-white cursor-pointer"
              >
                Couldn&apos;t make your picture. Try again
              </button>
            ) : (
              <p role="status" className="text-sm text-[#B68EDA]">Making your picture...</p>
            )}
          </div>
          <p role="status" className="min-h-5 my-2 text-center text-sm text-zinc-400">{message}</p>
        </>
      )}

      <div className="grid grid-cols-2 min-[400px]:grid-flow-col min-[400px]:grid-cols-none min-[400px]:auto-cols-fr gap-2">
        {!isEmpty && (
          <>
            {canShare && <button type="button" onClick={handleShare} className={MAIN_BUTTON}>Share</button>}
            {canCopy && <button type="button" onClick={handleCopy} disabled={!picture} className={OTHER_BUTTON}>Copy</button>}
            {picture ? (
              <a href={picture.url} download={picture.file.name} className={`${canShare ? OTHER_BUTTON : MAIN_BUTTON} text-center`}>Download</a>
            ) : (
              <button type="button" disabled className={MAIN_BUTTON}>Download</button>
            )}
          </>
        )}
        <button type="button" onClick={onClose} className={OTHER_BUTTON}>Close</button>
      </div>
    </Dialog>
  )
}

export default ShareDialog
