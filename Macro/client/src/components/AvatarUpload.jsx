import { useState, useRef } from 'react'
import { uploadImage, updateMe } from '../api'

function AvatarUpload({ currentAvatarUrl, onSuccess }) {
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  function handleFileSelect(e) {
    const file = e.target.files[0]
    if (!file) return

    // validate on client side too
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP image')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('Image must be under 10MB')
      return
    }

    // show preview immediately
    const reader = new FileReader()
    reader.onload = e => setPreview(e.target.result)
    reader.readAsDataURL(file)

    handleUpload(file)
  }

  async function handleUpload(file) {
    setUploading(true)
    setError('')
    try {
      const processedUrl = await uploadImage(file, 'avatar')

      // poll until the processed image is available
      // the Function takes a few seconds to process
      await pollForImage(processedUrl)

      // save the URL to the user's profile
      await updateMe({ avatarUrl: processedUrl })
      onSuccess(processedUrl)
    } catch (err) {
      setError(err.message)
      setPreview(null)
    } finally {
      setUploading(false)
    }
  }

  async function pollForImage(url, attempts = 10, delay = 1500) {
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await fetch(url, { method: "HEAD" })
        if (res.ok) return
      } catch {error}
      await new Promise(r => setTimeout(r, delay))
    }
    throw new Error("Image processing timed out — try again")
  }

  const displayUrl = preview || currentAvatarUrl

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative cursor-pointer group"
        onClick={() => !uploading && inputRef.current?.click()}
      >
        {displayUrl ? (
          <img
            src={displayUrl}
            className="w-24 h-24 rounded-full object-cover ring-2 ring-purple-500"
            alt="Avatar"
          />
        ) : (
          <div className="w-24 h-24 rounded-full bg-purple-900 flex items-center justify-center text-3xl font-bold text-white ring-2 ring-purple-500">
            ?
          </div>
        )}

        {/* Overlay */}
        <div className={`absolute inset-0 rounded-full flex items-center justify-center transition-opacity ${
          uploading
            ? 'bg-black/60'
            : 'bg-black/0 group-hover:bg-black/50 opacity-0 group-hover:opacity-100'
        }`}>
          {uploading ? (
            <div className="text-white text-xs text-center px-2">
              Processing...
            </div>
          ) : (
            <div className="text-white text-xs text-center px-2">
              Change photo
            </div>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        className="hidden"
      />

      {error && (
        <p className="text-red-400 text-xs text-center">{error}</p>
      )}

      {!uploading && (
        <button
          onClick={() => inputRef.current?.click()}
          className="text-xs text-zinc-500 hover:text-[#B68EDA] transition-colors"
        >
          Upload photo
        </button>
      )}
    </div>
  )
}

export default AvatarUpload