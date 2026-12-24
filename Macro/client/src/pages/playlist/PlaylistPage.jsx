import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import {useNavigate } from 'react-router-dom'
import { heroImg, } from '../../assets/assets.js'
import {Button} from "@material-tailwind/react";

import {
getPlaylist,
likePlaylist,
unlikePlaylist,
getUserCatalog,
} from '../../api'
import CatalogSelect from '../../components/CatalogSelect'
import { useLogin } from '../../components/useLogin'

function PlaylistPage({ user: currentUser, sqlUser }) {
    const nav = useNavigate();
    const { goToLogin } = useLogin()
    const myId = sqlUser?.id

    const { id } = useParams()
    const [playlist, setPlaylist] = useState(null)
    // My catalog status for each game
    const [catalog, setCatalog] = useState({})
    const [liked, setLiked] = useState(false)
    const [likeCount, setLikeCount] = useState(0)
    const savingLike = useRef(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    useEffect(() => {
    async function load() {
        try {
        const data = await getPlaylist(id)
        setPlaylist(data)
        setLikeCount(data.like_count || 0)
        setLiked(!!data.liked_by_me)
    } catch (err) {
        setError(err.status === 404 ? "This playlist doesn't exist or is private." : `Error: ${err.message}`)
    } finally {
        setLoading(false)
    }
    }
    load()
}, [id, currentUser])

useEffect(() => {
    if (!myId) return
    getUserCatalog(myId)
        .then(entries => setCatalog(Object.fromEntries(entries.map(e => [e.igdb_id, e.status]))))
        .catch(console.error)
}, [myId])

function handleCatalogSaved(igdbId, status) {
    setCatalog(prev => ({ ...prev, [igdbId]: status }))
}

async function handleLike() {
    if (!currentUser) return goToLogin()
    if (savingLike.current) return
    savingLike.current = true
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
    } finally {
    savingLike.current = false
    }
}

if (loading) return (
    <div className="flex justify-center items-center min-h-screen text-[#B68EDA]">
    Loading...
    </div>
)

if (error) return (
    <div className="flex justify-center items-center min-h-screen text-red-400">
    {error}
    </div>
)

if (!playlist) return null

const isOwner = myId === playlist.user_id

return (
    <div className="min-h-screen bg-[#0e0a15] text-white">

    {/* Header */}
    <div className="bg-[#160f20] border-b border-purple-900/30">

        

        <div className="max-w-4xl mx-auto px-6 py-8">
        {/* The logo moves above the title when there is no room beside it */}
        <div className="-ml-6 -mt-3 mb-4 min-[1360px]:absolute min-[1360px]:left-4 min-[1360px]:m-0 flex items-center z-6 drop-shadow-[0_0_2px_#B68EDA]">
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
            <button
                onClick={handleLike}
                aria-pressed={liked}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm transition-colors cursor-pointer ${
                liked
                    ? 'bg-purple-900/30 border-purple-500 text-purple-300'
                    : 'border-zinc-700 text-zinc-400 hover:border-purple-500'
                }`}
            >
                ♥ {likeCount > 0 ? likeCount : ''} {liked ? 'Liked' : 'Like'}
            </button>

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
        <p className="text-zinc-500 text-sm">
            No games in this playlist yet.
            {isOwner && ' Open any game and choose "+ Playlist" to add it here.'}
        </p>
        ) : (
        <div className="space-y-2">
            {playlist.games.map((game, i) => (
            <div
                key={game.id}
                className="flex items-center gap-3 bg-[#160f20] border border-purple-900/20 rounded-xl p-3 hover:border-purple-500/40 transition-colors"
            >
            <Link
                to={`/games/${game.igdb_id}`}
                className="flex flex-1 min-w-0 items-center gap-3 sm:gap-4 group"
            >
                {/* Position number */}
                <span className="hidden sm:block text-zinc-700 text-sm w-6 text-center shrink-0">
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
                <p className="text-sm sm:text-base text-white font-medium group-hover:text-[#B68EDA] transition-colors line-clamp-2">
                    {game.title || game.igdb_id}
                </p>
                <p className="hidden sm:block text-zinc-600 text-xs mt-0.5">
                    Added {new Date(game.added_at).toLocaleDateString()}
                </p>
                </div>
            </Link>
            {currentUser ? (
                <CatalogSelect game={game} status={catalog[game.igdb_id]} onSaved={handleCatalogSaved} />
            ) : (
                <button
                    onClick={goToLogin}
                    className="shrink-0 px-2.5 py-2 text-xs sm:text-sm text-[#B68EDA] bg-[#1f152e] border border-purple-900/40 rounded-lg hover:border-purple-500/60 transition-colors cursor-pointer"
                >
                    + Catalog
                </button>
            )}
            </div>
            ))}
        </div>
        )}
    </div>
    </div>
)
}

export default PlaylistPage