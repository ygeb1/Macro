import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import {useNavigate } from 'react-router-dom'
import { heroImg, } from '../../assets/assets.js'
import {Button} from "@material-tailwind/react";

import {
getPlaylist,
//likeReview,
getMe,
} from '../../api'

// reuse api functions
const BASE_URL = import.meta.env.VITE_API_URL;

async function authHeaders() {
const { getToken } = await import('../../auth')
const token = await getToken()
return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
}
}

async function likePlaylist(id) {
const res = await fetch(`${BASE_URL}/playlists/${id}/like`, {
    method: 'POST',
    headers: await authHeaders(),
})
if (!res.ok) throw new Error('Failed to like')
return res.json()
}

async function unlikePlaylist(id) {
const res = await fetch(`${BASE_URL}/playlists/${id}/like`, {
    method: 'DELETE',
    headers: await authHeaders(),
})
if (!res.ok) throw new Error('Failed to unlike')
return res.json()
}

function PlaylistPage({ user: currentUser }) {
    const nav = useNavigate();

    const { id } = useParams()
    const [playlist, setPlaylist] = useState(null)
    const [currentUserData, setCurrentUserData] = useState(null)
    const [liked, setLiked] = useState(false)
    const [likeCount, setLikeCount] = useState(0)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    useEffect(() => {
    async function load() {
        try {
        const data = await getPlaylist(id)
        setPlaylist(data)
        setLikeCount(data.like_count || 0)

        if (currentUser) {
            try {
            const me = await getMe()
            setCurrentUserData(me)
        } catch {error}
        }
    } catch (err) {
        setError(err.message)
    } finally {
        setLoading(false)
    }
    }
    load()
}, [id, currentUser])

async function handleLike() {
    if (!currentUser) return
    try {
    if (liked) {
        await unlikePlaylist(id)
        setLiked(false)
        setLikeCount(prev => Math.max(0, prev - 1))
    } else {
        await likePlaylist(id)
        setLiked(true)
        setLikeCount(prev => prev + 1)
    }
    } catch (err) {
    console.error(err)
    }
}

if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
    Loading...
    </div>
)

if (error) return (
    <div className="flex justify-center items-center min-h-screen text-red-400">
    Error: {error}
    </div>
)

if (!playlist) return null

const isOwner = currentUserData?.id === playlist.user_id

return (
    <div className="min-h-screen bg-[#0e0a15] text-white">

    {/* Header */}
    <div className="bg-[#160f20] border-b border-purple-900/30">

        

        <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="absolute left-4 flex items-center z-6 drop-shadow-[0_0_2px_#B68EDA]">
            <Button className="cursor-pointer" onClick={() => nav('/dashboard')}><img className="w-43.75" src={heroImg} /></Button>
        </div>
        {/* Preview covers grid */}
        {playlist.games?.length > 0 && (
            <div className="flex gap-2 mb-6">
            {playlist.games.slice(0, 4).map((game, /*i*/) => (
                game.cover_url ? (
                <img
                    key={game.id}
                    src={game.cover_url}
                    alt={game.title}
                    className="w-16 h-22 object-cover rounded-lg"
                    style={{ height: '88px' }}
                />
                ) : (
                <div
                    key={game.id}
                    className="w-16 bg-purple-900/20 rounded-lg flex items-center justify-center text-zinc-700 text-xs"
                    style={{ height: '88px' }}
                >
                    ?
                </div>
                )
            ))}
            {playlist.games.length > 4 && (
                <div
                className="w-16 bg-purple-900/20 rounded-lg flex items-center justify-center text-zinc-500 text-sm font-medium"
                style={{ height: '88px' }}
                >
                +{playlist.games.length - 4}
                </div>
            )}
            </div>
        )}

        <h1 className="text-3xl font-bold text-white mb-2">{playlist.title}</h1>

        {playlist.description && (
            <p className="text-zinc-400 text-sm mb-4 max-w-2xl">{playlist.description}</p>
        )}

        <div className="flex items-center gap-4 flex-wrap">
            <Link
            to={`/users/${playlist.user_id}`}
            className="flex items-center gap-2"
            >
            {playlist.avatar_url ? (
                <img
                src={playlist.avatar_url}
                className="w-6 h-6 rounded-full object-cover"
                alt={playlist.username}
                />
            ) : (
                <div className="w-6 h-6 rounded-full bg-purple-900 flex items-center justify-center text-white text-xs font-bold">
                {playlist.username?.[0]?.toUpperCase()}
                </div>
            )}
            <span className="text-[#B68EDA] text-sm hover:underline">
                {playlist.display_name || playlist.username}
            </span>
            </Link>

            <span className="text-zinc-600 text-sm">
            {playlist.game_count || playlist.games?.length || 0} games
            </span>

            <span className="text-zinc-600 text-sm">
            {new Date(playlist.created_at).toLocaleDateString()}
            </span>

            {/* Like button */}
            {currentUser && (
            <button
                onClick={handleLike}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm transition-colors ${
                liked
                    ? 'bg-purple-900/30 border-purple-500 text-purple-300'
                    : 'border-zinc-700 text-zinc-400 hover:border-purple-500'
                }`}
            >
                ♥ {likeCount > 0 ? likeCount : ''} Like
            </button>
            )}

            {isOwner && (
            <Link
                to={`/playlists/${id}/edit`}
                className="px-3 py-1.5 text-sm text-zinc-400 border border-zinc-700 rounded-lg hover:border-zinc-500 transition-colors"
            >
                Edit playlist
            </Link>
            )}
        </div>
        </div>
    </div>

    {/* Game list */}
    <div className="max-w-4xl mx-auto px-6 py-8">
        {!playlist.games?.length ? (
        <p className="text-zinc-500 text-sm">No games in this playlist yet.</p>
        ) : (
        <div className="space-y-2">
            {playlist.games.map((game, i) => (
            <Link
                key={game.id}
                to={`/games/${game.igdb_id}`}
                className="flex items-center gap-4 bg-[#160f20] border border-purple-900/20 rounded-xl p-3 hover:border-purple-500/40 transition-colors group"
            >
                {/* Position number */}
                <span className="text-zinc-700 text-sm w-6 text-center shrink-0">
                {i + 1}
                </span>

                {/* Cover */}
                {game.cover_url ? (
                <img
                    src={game.cover_url}
                    alt={game.title}
                    className="w-10 h-14 object-cover rounded-lg shrink-0"
                />
                ) : (
                <div className="w-10 h-14 bg-purple-900/20 rounded-lg shrink-0 flex items-center justify-center text-zinc-700 text-xs">
                    ?
                </div>
                )}

                {/* Title */}
                <div className="flex-1 min-w-0">
                <p className="text-white font-medium group-hover:text-[#B68EDA] transition-colors truncate">
                    {game.title || game.igdb_id}
                </p>
                <p className="text-zinc-600 text-xs mt-0.5">
                    Added {new Date(game.added_at).toLocaleDateString()}
                </p>
                </div>

                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-zinc-700 group-hover:text-purple-500 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
            </Link>
            ))}
        </div>
        )}
    </div>
    </div>
)
}

export default PlaylistPage