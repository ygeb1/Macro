import { Link } from 'react-router-dom'
import { useLogin } from '../../components/useLogin'

// Introduces Macro to signed-out visitors
function Welcome() {
  const { signUpLink } = useLogin()

  return (
    <section className="px-6 py-8 sm:py-10 text-center bg-linear-to-br from-[#1f152e] to-[#160f20] border border-purple-900/40 rounded-2xl">
      <h1 className="text-2xl sm:text-3xl font-bold text-white">Keep track of every game you play</h1>
      <p className="max-w-xl mx-auto mt-3 text-zinc-400">
        Build your catalog, write reviews and guides, share playlists, and see what your friends are playing.
      </p>
      <Link
        {...signUpLink}
        className="inline-block mt-6 px-6 py-3 font-semibold text-white bg-purple-700 border border-purple-500/50 rounded-xl hover:bg-purple-800 transition-colors"
      >
        Sign up
      </Link>
    </section>
  )
}

export default Welcome
