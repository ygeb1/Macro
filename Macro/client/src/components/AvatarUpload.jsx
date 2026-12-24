import { useState, useRef } from 'react'
import { uploadImage } from '../api'

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_SIZE = 5 * 1024 * 1024

const LINK_BUTTON = 'text-xs text-zinc-400 underline underline-offset-2 hover:text-[#B68EDA] transition-colors cursor-pointer'

function AvatarUpload({ inputId, currentUrl, onChange, uploading, setUploading }) {
  const inputRef = useRef(null)
  const [usingLink, setUsingLink] = useState(false)
  const [link, setLink] = useState('')
  const [error, setError] = useState('')

  async function handleFile(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!TYPES.includes(file.type)) return setError('Choose a JPEG, PNG, WebP or GIF image')
    if (file.size > MAX_SIZE) return setError('Your picture must be under 5MB')

    setError('')
    setUploading(true)
    try {
      onChange(await uploadImage(file, 'avatar'))
      setUsingLink(false)
      setLink('')
    } catch {
      setError('Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  function handleLink(value) {
    setLink(value)
    onChange(value.trim() || currentUrl)
  }

  function toggleLink() {
    if (usingLink && link) handleLink('')
    setUsingLink(!usingLink)
    setError('')
  }

  return (
    <div>
      <span className="block text-xs text-zinc-400 mb-1">Profile picture</span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={TYPES.join(',')}
        onChange={handleFile}
        disabled={uploading}
        className="hidden"
      />
      {usingLink ? (
        <input
          type="url"
          value={link}
          onChange={e => handleLink(e.target.value)}
          placeholder="https://..."
          aria-label="Picture link"
          autoFocus
          className="w-full px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
        />
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current.click()}
          className="w-full px-3 py-2 text-sm text-[#B68EDA] bg-purple-500/10 border border-dashed border-purple-500/40 rounded-lg hover:bg-purple-500/20 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
        >
          {uploading ? 'Uploading...' : 'Upload a picture'}
        </button>
      )}
      <div className="flex justify-between gap-3 mt-1.5">
        <span className="text-xs text-zinc-500">{usingLink ? '' : 'Up to 5MB'}</span>
        <button type="button" disabled={uploading} onClick={toggleLink} className={LINK_BUTTON}>
          {usingLink ? 'Upload a picture instead' : 'Use a link instead'}
        </button>
      </div>
      {error && <p role="alert" className="text-red-400 text-xs mt-1">{error}</p>}
    </div>
  )
}

export default AvatarUpload
