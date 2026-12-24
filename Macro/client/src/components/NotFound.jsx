import { Link } from 'react-router-dom'
import Header from './header/header'

const LINK_CLASS = 'px-5 py-2.5 text-sm font-semibold rounded-lg border transition-colors'

function NotFound({ title = 'Page not found', text = "This page doesn't exist or has moved.", user, sqlUser }) {
  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">
      <Header user={user} sqlUser={sqlUser} />
      <main className="px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-zinc-400">{text}</p>
        <div className="flex justify-center gap-3 mt-8">
          <Link to="/dashboard" className={`${LINK_CLASS} bg-purple-700 border-purple-500/50 hover:bg-purple-800`}>Go home</Link>
          <Link to="/search" className={`${LINK_CLASS} text-[#B68EDA] border-purple-900/60 hover:border-purple-500/60`}>Search</Link>
        </div>
      </main>
    </div>
  )
}

export default NotFound
