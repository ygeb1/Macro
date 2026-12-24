import { useEffect, useId, useRef } from 'react'

function Dialog({ title, onClose, children }) {
  const dialogRef = useRef(null)
  const titleId = useId()

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-3rem)] max-w-sm p-6 bg-[#1a1025] border border-purple-900/40 rounded-xl text-white backdrop:bg-black/60"
    >
      <h2 id={titleId} className="mb-4 text-lg font-semibold wrap-anywhere">{title}</h2>
      {children}
    </dialog>
  )
}

export default Dialog
