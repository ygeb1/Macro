import '../../index.css'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { login, register, resetPassword } from '../../auth'

function Login() {
  const { state } = useLocation()
  const [mode, setMode] = useState(state?.mode || 'register')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const isLogin = mode === 'login'
  const isRegister = mode === 'register'
  const isReset = mode === 'reset'

  function switchMode(next) {
    setMode(next)
    setError('')
    setResetSent(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (isReset) {
        await resetPassword(email)
        setResetSent(true)
      } else if (isLogin) {
        // Login flow
        await login(email, password)
        // onAuthStateChanged in App.jsx will handle redirect
      } else {
        // Registration flow
        if (password !== confirmPassword) {
          setError('Passwords do not match')
          setLoading(false)
          return
        }
        // Create the Firebase user. App.jsx then creates the Macro profile
        // from these details as soon as Firebase signs the new user in.
        await register(email, password, {
          username: username.trim(),
          displayName: displayName.trim(),
        })
      }
    } catch (err) {
      if (isReset && err.code === 'auth/user-not-found') {
        // Don't reveal which emails have accounts
        setResetSent(true)
      } else if (err.code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait a few minutes and try again.')
      } else if (err.code === 'auth/email-already-in-use') {
        setError('An account with this email already exists')
      } else if (err.code === 'auth/weak-password') {
        setError('Password must be at least 6 characters')
      } else if (err.code === 'auth/invalid-email') {
        setError('Invalid email address')
      } else if (err.code === 'auth/invalid-credential') {
        setError('Invalid email or password')
      } else {
        setError(err.message)
      }
    } finally {
      setLoading(false)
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
            {isReset ? 'Reset your password' : 'Welcome to Macro!'}
          </h2>
          <p className="text-center text-zinc-400 mt-3">
            {isReset
              ? "Enter your email and we'll send you a link to choose a new one."
              : isLogin ? 'Login to your account.' : 'Create an account to continue.'}
          </p>
        </div>

        <div className="mt-10 px-10 pb-10">

          {/* Username — registration only */}
          {isRegister && (
            <div className="relative mb-6">
              <label className="block mb-3 text-sm font-medium text-zinc-200">
                Username
              </label>
              <input
                placeholder="yourusername"
                className="block w-full px-4 py-3 mt-2 border-2 rounded-lg border-zinc-600 bg-zinc-800 text-zinc-200 focus:border-purple-400 focus:ring-opacity-50 focus:outline-none focus:ring focus:ring-purple-400"
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
              />
            </div>
          )}

          {/* Display name — registration only */}
          {isRegister && (
            <div className="relative mb-6">
              <label className="block mb-3 text-sm font-medium text-zinc-200">
                Display Name
              </label>
              <input
                placeholder="Your Name"
                className="block w-full px-4 py-3 mt-2 border-2 rounded-lg border-zinc-600 bg-zinc-800 text-zinc-200 focus:border-purple-400 focus:ring-opacity-50 focus:outline-none focus:ring focus:ring-purple-400"
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                required
              />
            </div>
          )}

          {/* Email */}
          <div className="relative">
            <label className="block mb-3 text-sm font-medium text-zinc-200">
              Email
            </label>
            <input
              placeholder="you@example.com"
              className="block w-full px-4 py-3 mt-2 border-2 rounded-lg border-zinc-600 bg-zinc-800 text-zinc-200 focus:border-purple-400 focus:ring-opacity-50 focus:outline-none focus:ring focus:ring-purple-400"
              type="email"
              value={email}
              onChange={e => {
                setEmail(e.target.value)
                setResetSent(false)
              }}
              required
            />
          </div>

          {/* Password */}
          {!isReset && (
          <div className="mt-6">
            <label className="block mb-3 text-sm font-medium text-zinc-200">
              Password
            </label>
            <input
              placeholder="••••••••"
              className="block w-full px-4 py-3 mt-2 border-2 rounded-lg border-zinc-600 bg-zinc-800 text-zinc-200 focus:border-purple-400 focus:ring-opacity-50 focus:outline-none focus:ring focus:ring-purple-400"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
            {isLogin && (
              <div className="mt-3 text-right">
                <button
                  type="button"
                  className="text-sm text-[#B68EDA] hover:text-white transition-colors cursor-pointer"
                  onClick={() => switchMode('reset')}
                >
                  Forgot password?
                </button>
              </div>
            )}
          </div>
          )}

          {/* Confirm password — registration only */}
          {isRegister && (
            <div className="mt-6">
              <label className="block mb-3 text-sm font-medium text-zinc-200">
                Confirm Password
              </label>
              <input
                placeholder="••••••••"
                className="block w-full px-4 py-3 mt-2 border-2 rounded-lg border-zinc-600 bg-zinc-800 text-zinc-200 focus:border-purple-400 focus:ring-opacity-50 focus:outline-none focus:ring focus:ring-purple-400"
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          )}

          {/* Error message */}
          {error && (
            <p className="mt-4 text-sm text-red-400 text-center">{error}</p>
          )}

          {resetSent && (
            <p role="status" className="mt-6 px-4 py-3 text-sm text-[#E4CAFB] bg-purple-500/10 border border-purple-500/40 rounded-lg">
              If <span className="font-semibold break-all">{email}</span> has an account, a reset link is on its way. Check your spam folder too.
            </p>
          )}

          {/* Submit button */}
          <div className="mt-10">
            <button
              className="w-full px-4 py-3 tracking-wide text-white transition-colors duration-200 transform bg-linear-to-r from-purple-500 to-violet-400 rounded-lg hover:from-purple-700 hover:to-violet-700 focus:outline-none focus:ring-4 focus:ring-purple-800 disabled:opacity-50"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Please wait...' : isReset ? (resetSent ? 'Send again' : 'Send reset link') : isLogin ? 'Login' : 'Create Account'}
            </button>
          </div>
        </div>

        {/* Toggle between login and register */}
        <div className="px-8 py-4 bg-linear-to-br from-[#3E364B]/20 to-[#8726B7]/1">
          <div className="text-sm text-[#E4CAFB] text-center">
            {isReset ? 'Remembered it? ' : isLogin ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              className="font-medium underline"
              onClick={() => switchMode(isLogin ? 'register' : 'login')}
            >
              {isLogin ? 'Register' : 'Login'}
            </button>
          </div>
          <div className="mt-2 text-sm text-center">
            <Link to="/dashboard" className="text-zinc-400 hover:text-white transition-colors">
              Browse without an account
            </Link>
          </div>
        </div>
      </form>
    </div>
  )
}

export default Login