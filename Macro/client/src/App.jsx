import { useState, useEffect, useCallback } from 'react'
import { createBrowserRouter, RouterProvider, Routes, Route, Link, Navigate } from 'react-router-dom';
import Header from './components/header/header.jsx'
import Module from './components/module/module.jsx'
import Radio from './components/radio/radio.jsx'
import Login from './pages/login/login.jsx'
import Profile from './pages/profile/profile.jsx'
import UserProfile from './pages/profile/UserProfile.jsx'
import MyProfile from './pages/profile/MyProfile.jsx'
import Game from './pages/game/game.jsx'
import Search from './pages/search/search.jsx'
import Dashboard from './pages/dashboard/Dashboard.jsx'
import GuideEditor from './pages/guide/GuideEditor.jsx'
import GuidePage from './pages/guide/GuidePage.jsx'
import PlaylistPage from './pages/playlist/PlaylistPage.jsx'
import PlaylistEditPage from './pages/playlist/PlaylistEditPage.jsx'
import CompleteProfile from './pages/login/CompleteProfile.jsx'
import Loader from './components/loader/Loader.jsx'
import { onAuthChange, takePendingProfile } from './auth'
import { getMe, registerUser } from './api'
import './App.css'



function App() {
  const [user, setUser] = useState(null)
  const [sqlUser, setSqlUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('home')
  // Signed in to Firebase but no Macro profile yet
  const [profileMissing, setProfileMissing] = useState(false)

  const [signUpAttempt, setSignUpAttempt] = useState(null)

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
            } catch (err) {
              setSignUpAttempt({ ...pending, error: err })
            }
          }
          await loadProfile()
        } else {
          setSqlUser(null)
          setProfileMissing(false)
          setSignUpAttempt(null)
        }
        setLoading(false)
      })
      return unsubscribe
    }, [loadProfile])



    if (loading) {
        return <Loader fullScreen />
      }

    if (user && profileMissing) {
      return <CompleteProfile attempt={signUpAttempt} onComplete={loadProfile} />
    }
  return (
    

    
    <div>
        <Routes>
          <Route path="/users/:id" element={<UserProfile user={user} sqlUser={sqlUser} />} />

          <Route path="/guides/:id" element={<GuidePage user={user} sqlUser={sqlUser}/>} />
          <Route path="/guides/:id/edit" element={
            user ? <GuideEditor user={user} sqlUser={sqlUser}/> : <Navigate to="/login" replace />
          } />
          <Route path="/guides/new" element={
            user ? <GuideEditor user={user} sqlUser={sqlUser}/> : <Navigate to="/login" replace />
          } />

          <Route path="/playlists/:id" element={<PlaylistPage user={user} sqlUser={sqlUser} />} />
          <Route path="/playlists/:id/edit" element={
            user ? <PlaylistEditPage user={user} sqlUser={sqlUser} /> : <Navigate to="/login" replace />
          } />


          <Route path="/profile" element={
            user ? <MyProfile onProfileUpdate={setSqlUser} /> : <Navigate to="/login" replace />
          } />
          
          <Route path="/" element={
            user ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />
          }/>
          <Route path="/dashboard" element={
            user ? <Dashboard user={user} sqlUser={sqlUser} /> : <Navigate to="/login" replace />
          } />
          <Route path="/games/:id" element={<Game user={user} sqlUser={sqlUser}/>} />
          <Route path="/search" element={<Search user={user} sqlUser={sqlUser} />} />
          <Route path="/dashboard" element={
            user ? (
              <div className="bg">
                <Header radio={<Radio activeTab={activeTab} onTabChange={setActiveTab} />} user={user} sqlUser={sqlUser} />
                <div className="flex justify-center items-center min-h-screen">
                  <Module/>
                </div>
              </div>
            ) : (
              <Navigate to="/login" replace />
            )
          }/>

          <Route path="/login" element={
            user ? <Navigate to="/dashboard" replace /> : <Login />
          }/>

          <Route path="/profile" element={
            user ? <Profile user={user} sqlUser={sqlUser}/> : <Navigate to="/login" replace />
          }/>

        </Routes>
    </div>
  )
}

// Leaving a page can only be blocked with this kind of router
const router = createBrowserRouter([{ path: '*', element: <App /> }])

function Root() {
  return <RouterProvider router={router} />
}

export default Root
