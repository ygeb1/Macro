import { useCallback, useEffect, useMemo, useState } from 'react'
import Dialog from './Dialog'
import { MessagesContext } from './messagesContext'

const MESSAGE_MS = 4000
const UNDO_MS = 8000

function MessagesProvider({ children }) {
  const [message, setMessage] = useState(null)
  const [question, setQuestion] = useState(null)

  const showMessage = useCallback((text, onUndo) => setMessage({ text, onUndo }), [])
  const showError = useCallback(text => setMessage({ text, failed: true }), [])
  const confirm = useCallback(
    details => new Promise(resolve => setQuestion({ ...details, resolve })),
    []
  )

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), message.onUndo ? UNDO_MS : MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  function answer(confirmed) {
    question.resolve(confirmed)
    setQuestion(null)
  }

  const value = useMemo(() => ({ showMessage, showError, confirm }), [showMessage, showError, confirm])

  return (
    <MessagesContext.Provider value={value}>
      {children}
      <div role="status" className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 pointer-events-none">
        {message && (
          <p className={`max-w-md px-5 py-3 text-sm font-semibold text-white border rounded-xl shadow-xl shadow-black/50 ${
            message.failed ? 'bg-red-950 border-red-500/50' : 'bg-[#2a1a3f] border-purple-500/50'
          }`}>
            {message.text}
            {message.onUndo && (
              <button
                type="button"
                onClick={() => {
                  message.onUndo()
                  setMessage(null)
                }}
                className="ml-4 text-[#d9b8f5] underline underline-offset-2 hover:text-white pointer-events-auto cursor-pointer"
              >
                Undo
              </button>
            )}
          </p>
        )}
      </div>
      {question && (
        <Dialog title={question.title} onClose={() => answer(false)}>
          {question.text && <p className="mb-6 text-sm text-zinc-400">{question.text}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => answer(false)}
              className="px-4 py-2 text-sm text-zinc-300 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => answer(true)}
              className="px-4 py-2 text-sm bg-red-700 rounded-lg hover:bg-red-600 transition-colors cursor-pointer"
            >
              {question.button}
            </button>
          </div>
        </Dialog>
      )}
    </MessagesContext.Provider>
  )
}

export default MessagesProvider
