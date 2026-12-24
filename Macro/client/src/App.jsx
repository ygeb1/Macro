import { useState, useEffect, useCallback } from 'react'
import { createBrowserRouter, RouterProvider, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Login from './pages/login/login.jsx'
import UserProfile from './pages/profile/UserProfile.jsx'
import MyProfile from './pages/profile/MyProfile.jsx'
import Game from './pages/game/game.jsx'
import Settings from './pages/settings/Settings.jsx'
import Search from './pages/search/search.jsx'
import Dashboard from './pages/dashboard/Dashboard.jsx'
import GuideEditor from './pages/guide/GuideEditor.jsx'
import GuidePage from './pages/guide/GuidePage.jsx'
import PlaylistPage from './pages/playlist/PlaylistPage.jsx'
import PlaylistEditPage from './pages/playlist/PlaylistEditPage.jsx'
import CompleteProfile from './pages/login/CompleteProfile.jsx'
import PickGenres from './pages/login/PickGenres.jsx'
import NotFound from './components/NotFound.jsx'
import MessagesProvider from './components/MessagesProvider.jsx'
import Loader from './components/loader/Loader.jsx'
import { onAuthChange, takePendingProfile } from './auth'
import { getMe, registerUser } from './api'



// Visitors come back to this page after logging in
function RequireLogin({ user, children }) {
  const { pathname, search } = useLocation()
  if (user) return children
  return <Navigate to="/login" state={{ from: pathname + search, mode: 'login' }} replace />
}

function App() {
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [sqlUser, setSqlUser] = useState(null)
  const [loading, setLoading] = useState(true)
  // Signed in to Firebase but no Macro profile yet
  const [profileMissing, setProfileMissing] = useState(false)

  const [signUpAttempt, setSignUpAttempt] = useState(null)
  const [pickingGenres, setPickingGenres] = useState(false)

  const loadProfile = useCallback(async () => {
    try {
      const me = await getMe()
      setSqlUser(me)
      setProfileMissing(false)
    } catch (err) {
      console.log(err)
      setSqlUser(null)
      setProfileMissing(err.status === 404)
    }
  }, [])

  async function handleProfileCreated() {
    setPickingGenres(true)
    await loadProfile()
  }

  useEffect(() => {
      const unsubscribe = onAuthChange(async (firebaseUser) => {
        setUser(firebaseUser)
        if (firebaseUser) {
          setLoading(true)
          //create the Macro profile before loading it
          const pending = takePendingProfile()
          if (pending) {
            try {
              await registerUser(pending.username, pending.displayName, await firebaseUser.getIdToken())
              setPickingGenres(true)
            } catch (err) {
              setSignUpAttempt({ ...pending, error: err })
            }
          }
          await loadProfile()
        } else {
          setSqlUser(null)
          setProfileMissing(false)
          setSignUpAttempt(null)
          setPickingGenres(false)
        }
        setLoading(false)
      })
      return unsubscribe
    }, [loadProfile])



    if (loading) {
        return <Loader fullScreen />
      }

    if (user && profileMissing) {
      return <CompleteProfile attempt={signUpAttempt} onComplete={handleProfileCreated} />
    }

    if (sqlUser && pickingGenres) {
      return <PickGenres onDone={() => setPickingGenres(false)} />
    }
  return (
    

    
    <div>
        <Routes>
          <Route path="/users/:id" element={<UserProfile user={user} sqlUser={sqlUser} />} />

          <Route path="/guides/:id" element={<GuidePage user={user} sqlUser={sqlUser}/>} />
          <Route path="/guides/:id/edit" element={
            <RequireLogin user={user}><GuideEditor user={user} sqlUser={sqlUser}/></RequireLogin>
          } />
          <Route path="/guides/new" element={
            <RequireLogin user={user}><GuideEditor user={user} sqlUser={sqlUser}/></RequireLogin>
          } />

          <Route path="/playlists/:id" element={<PlaylistPage user={user} sqlUser={sqlUser} />} />
          <Route path="/playlists/:id/edit" element={
            <RequireLogin user={user}><PlaylistEditPage user={user} sqlUser={sqlUser} /></RequireLogin>
          } />


          <Route path="/profile" element={
            <RequireLogin user={user}><MyProfile onProfileUpdate={setSqlUser} /></RequireLogin>
          } />
          <Route path="/settings" element={
            <RequireLogin user={user}><Settings user={user} sqlUser={sqlUser} onProfileUpdate={setSqlUser} /></RequireLogin>
          } />
          
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard user={user} sqlUser={sqlUser} />} />
          <Route path="/games/:id" element={<Game user={user} sqlUser={sqlUser}/>} />
          <Route path="/search" element={<Search user={user} sqlUser={sqlUser} />} />
          <Route path="/login" element={
            user ? <Navigate to={location.state?.from || '/dashboard'} replace /> : <Login />
          }/>
          <Route path="*" element={<NotFound user={user} sqlUser={sqlUser} />} />
        </Routes>
    </div>
  )
}

// Leaving a page can only be blocked with this kind of router
const router = createBrowserRouter([{ path: '*', element: <MessagesProvider><App /></MessagesProvider> }])

function Root() {
  return <RouterProvider router={router} />
}

export default Root
