import { useState } from 'react'
import FollowedTags from '../../components/FollowedTags'

// Shown once, right after signing up
function PickGenres({ onDone }) {
  const [count, setCount] = useState(0)

  return (
    <main className="flex justify-center items-center min-h-screen px-4 py-10">
      <div className="w-full max-w-2xl p-6 sm:p-10 bg-linear-to-br from-[#271B3C]/20 to-[#8726B7]/1 shadow-2xl rounded-2xl ring-3 ring-purple-300/90">
        <h1 className="text-2xl sm:text-3xl font-bold text-center text-white">What do you like to play?</h1>
        <p className="mt-3 mb-8 text-center text-zinc-400">
          Your Feed shows reviews, guides and playlists from the genres you follow. You can change these on your profile.
        </p>
        <FollowedTags genresOnly onChange={follows => setCount(follows.length)} />
        <button
          type="button"
          onClick={onDone}
          className="block w-full sm:w-64 mx-auto mt-10 px-4 py-3 text-white bg-linear-to-r from-purple-500 to-violet-400 rounded-lg hover:from-purple-700 hover:to-violet-700 transition-colors cursor-pointer"
        >
          {count > 0 ? 'Continue' : 'Skip for now'}
        </button>
      </div>
    </main>
  )
}

export default PickGenres
