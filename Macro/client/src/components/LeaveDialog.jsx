import Dialog from './Dialog'

function LeaveDialog({ onStay, onLeave }) {
  return (
    <Dialog title="Leave without saving?" onClose={onStay}>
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
    </Dialog>
  )
}

export default LeaveDialog
