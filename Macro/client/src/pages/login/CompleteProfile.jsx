import '../../index.css'
import { useState } from 'react'
import { getToken, logout } from '../../auth'
import { registerUser } from '../../api'

const INPUT_CLASS = "block w-full px-4 py-3 mt-2 border-2 rounded-lg border-zinc-600 bg-zinc-800 text-zinc-200 focus:border-purple-400 focus:ring-opacity-50 focus:outline-none focus:ring focus:ring-purple-400"

function describeError(err) {
  if (!err) return ''
  // 400/409 come with a readable message from the server, e.g. "Username already taken"
  if (err.status === 400 || err.status === 409) return err.message
  return 'Something went wrong creating your profile. Please try again.'
}

// Shown when someone is signed in to Firebase but has no Macro profile, e.g.
// sign-up failed after the Firebase account was created. 
function CompleteProfile({ attempt, onComplete }) {
  const [username, setUsername] = useState(attempt?.username || '')
  const [displayName, setDisplayName] = useState(attempt?.displayName || '')
  const [error, setError] = useState(() => describeError(attempt?.error))
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await registerUser(username.trim(), displayName.trim(), await getToken())
      await onComplete()
    } catch (err) {
      setError(describeError(err))
      setSaving(false)
    }
  }

  return (
    <div className="flex justify-center items-center min-h-screen">
      <form
        onSubmit={handleSubmit}
        className="w-100 bg-linear-to-br from-[#271B3C]/20 to-[#8726B7]/1 shadow-2xl rounded-2xl overflow-hidden ring-3 ring-purple-300/90"
      >
        <div className="px-8 py-10 md:px-10">
          <h2 className="text-3xl font-bold text-center text-white">
            Almost there!
          </h2>
          <p className="text-center text-zinc-400 mt-3">
            Choose a username to finish setting up your Macro profile.
          </p>
        </div>

        <div className="mt-4 px-10 pb-10">
          <div className="relative mb-6">
            <label className="block mb-3 text-sm font-medium text-zinc-200">
              Username
            </label>
            <input
              placeholder="yourusername"
              className={INPUT_CLASS}
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="relative mb-6">
            <label className="block mb-3 text-sm font-medium text-zinc-200">
              Display Name
            </label>
            <input
              placeholder="Your Name"
              className={INPUT_CLASS}
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              required
            />
          </div>

          {error && (
            <p className="mt-4 text-sm text-red-400 text-center">{error}</p>
          )}

          <div className="mt-10">
            <button
              className="w-full px-4 py-3 tracking-wide text-white transition-colors duration-200 transform bg-linear-to-r from-purple-500 to-violet-400 rounded-lg hover:from-purple-700 hover:to-violet-700 focus:outline-none focus:ring-4 focus:ring-purple-800 disabled:opacity-50"
              type="submit"
              disabled={saving}
            >
              {saving ? 'Please wait...' : 'Finish Setup'}
            </button>
          </div>
        </div>

        <div className="px-8 py-4 bg-linear-to-br from-[#3E364B]/20 to-[#8726B7]/1">
          <div className="text-sm text-[#E4CAFB] text-center">
            Not you?{' '}
            <button type="button" className="font-medium underline" onClick={() => logout()}>
              Log out
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

export default CompleteProfile
