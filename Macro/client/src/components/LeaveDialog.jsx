import { useEffect, useRef } from 'react'

function LeaveDialog({ onStay, onLeave }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="leave-title"
      onCancel={e => {
        e.preventDefault()
        onStay()
      }}
      className="m-auto w-[calc(100%-3rem)] max-w-sm p-6 bg-[#1a1025] border border-purple-900/40 rounded-xl text-white backdrop:bg-black/60"
    >
      <h2 id="leave-title" className="text-lg font-semibold mb-2">Leave without saving?</h2>
      <p className="text-sm text-zinc-400 mb-6">Your latest changes to this guide haven&apos;t been saved.</p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onStay}
          className="px-4 py-2 text-sm bg-purple-700 rounded-lg hover:bg-purple-800 transition-colors"
        >
          Stay
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="px-4 py-2 text-sm text-zinc-300 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors"
        >
          Leave
        </button>
      </div>
    </dialog>
  )
}

export default LeaveDialog
