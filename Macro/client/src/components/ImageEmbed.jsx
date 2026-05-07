import { useState, useRef } from 'react'
import { uploadImage } from '../api'

function ImageEmbed({ onInsert }) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  async function handleFileSelect(e) {
    const file = e.target.files[0]
    if (!file) return

    if (file.size > 10 * 1024 * 1024) {
      setError('Image must be under 10MB')
      return
    }

    setUploading(true)
    setError('')
    try {
      const processedUrl = await uploadImage(file, 'review')
      // wait a couple seconds for the Function to process
      await new Promise(r => setTimeout(r, 3000))
      onInsert(processedUrl)
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="text-zinc-500 hover:text-[#B68EDA] transition-colors text-sm disabled:opacity-50"
        title="Embed image"
      >
        {uploading ? 'Uploading...' : '📎 Image'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileSelect}
        className="hidden"
      />
      {error && <span className="text-red-400 text-xs">{error}</span>}
    </div>
  )
}

export default ImageEmbed
