import { useState } from 'react'
import { Link } from 'react-router-dom'
import Header from '../../components/header/header.jsx'
import { useMessages } from '../../components/messagesContext'
import { changePrivacy, changeUsername, deleteAccount } from '../../api'
import { changeEmail, changePassword, confirmPassword, logout, resetPassword } from '../../auth'

const MAX_USERNAME = 50

// Keyed by Firebase error code or API status
const ERRORS = {
  400: `Usernames can be up to ${MAX_USERNAME} characters.`,
  409: 'That username is already taken.',
  'auth/wrong-password': 'Your current password is incorrect.',
  'auth/invalid-credential': 'Your current password is incorrect.',
  'auth/weak-password': 'Your new password must be at least 6 characters.',
  'auth/email-already-in-use': 'An account with that email already exists.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/invalid-new-email': 'That email address is not valid.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'Could not connect. Check your internet and try again.',
  'passwords-differ': 'The new passwords do not match.',
  'same-email': 'That is already your email.',
}

function formError(code) {
  return Object.assign(new Error(code), { code })
}

function Field({ label, onChange, ...input }) {
  return (
    <label className="block">
      <span className="block text-sm text-zinc-400 mb-1.5">{label}</span>
      <input
        required
        onChange={e => onChange(e.target.value)}
        className="w-full bg-[#0e0a15] border border-purple-900/40 rounded-xl px-4 py-2.5 text-white placeholder-zinc-600 focus:outline-none focus:border-purple-500 transition-colors"
        {...input}
      />
    </label>
  )
}

// onSave returns the message to show when it works
function SettingsForm({ title, description, button, onSave, disabled, danger, otherAction, children }) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function clearResult() {
    setMessage('')
    setError('')
  }

  async function run(action) {
    clearResult()
    setSaving(true)
    try {
      setMessage(await action())
    } catch (err) {
      setError(ERRORS[err.code] || ERRORS[err.status] || 'Something went wrong. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    run(onSave)
  }

  return (
    <form
      onSubmit={handleSubmit}
      onChange={clearResult}
      aria-label={title}
      className={`bg-[#160f20] border rounded-2xl p-5 sm:p-6 space-y-4 ${danger ? 'border-red-900/50' : 'border-purple-900/30'}`}
    >
      <div>
        <h2 className="text-lg font-bold text-white">{title}</h2>
        <p className="text-sm text-zinc-500 mt-1 wrap-anywhere">{description}</p>
      </div>

      {children}

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {message && (
        <p role="status" className="px-4 py-3 text-sm text-[#E4CAFB] bg-purple-500/10 border border-purple-500/40 rounded-lg wrap-anywhere">
          {message}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="submit"
          disabled={saving || disabled}
          className={`px-5 py-2.5 text-sm font-medium text-white rounded-xl disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-default ${
            danger ? 'bg-red-800 hover:bg-red-700' : 'bg-purple-700 hover:bg-purple-800'
          }`}
        >
          {saving ? 'Please wait...' : button}
        </button>
        {otherAction && (
          <button
            type="button"
            disabled={saving}
            onClick={() => run(otherAction.run)}
            className="text-sm text-[#B68EDA] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
          >
            {otherAction.label}
          </button>
        )}
      </div>
    </form>
  )
}

function UsernameForm({ sqlUser, onProfileUpdate }) {
  const [username, setUsername] = useState(sqlUser?.username || '')
  const newUsername = username.trim()

  async function save() {
    const saved = await changeUsername(newUsername)
    onProfileUpdate(prev => ({ ...prev, username: saved.username }))
    setUsername(saved.username)
    return `You are now @${saved.username}.`
  }

  return (
    <SettingsForm
      title="Username"
      description="This is the @name other people see on your profile."
      button="Save username"
      onSave={save}
      disabled={!newUsername || newUsername === sqlUser?.username}
    >
      <Field label="Username" value={username} onChange={setUsername} maxLength={MAX_USERNAME} autoComplete="off" />
    </SettingsForm>
  )
}

function PrivacyForm({ sqlUser, onProfileUpdate }) {
  const isPrivate = Boolean(sqlUser?.is_private)

  async function save() {
    const saved = await changePrivacy(!isPrivate)
    onProfileUpdate(prev => ({ ...prev, is_private: saved.is_private }))
    return saved.is_private ? 'Your account is now private.' : 'Your account is now public.'
  }

  return (
    <SettingsForm
      title="Private account"
      description={isPrivate
        ? 'Your account is private. Only your followers can see your catalog, reviews, guides, playlists, comments and activity. If you make it public, everyone waiting to follow you is accepted.'
        : 'Your account is public. If you make it private, only your followers can see your catalog, reviews, guides, playlists, comments and activity. Your ratings still count toward game averages, and new followers need your approval.'}
      button={isPrivate ? 'Make account public' : 'Make account private'}
      onSave={save}
    />
  )
}

function EmailForm({ email }) {
  const [newEmail, setNewEmail] = useState('')
  const [password, setPassword] = useState('')

  async function save() {
    if (newEmail.toLowerCase() === email.toLowerCase()) throw formError('same-email')
    await changeEmail(password, newEmail)
    setNewEmail('')
    setPassword('')
    return `We sent a link to ${newEmail}. Open it to finish the change, then log in with your new email.`
  }

  return (
    <SettingsForm
      title="Email"
      description={`You log in with ${email}.`}
      button="Change email"
      onSave={save}
    >
      <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} autoComplete="email" />
      <Field label="Current password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
    </SettingsForm>
  )
}

function PasswordForm({ email }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [repeatPassword, setRepeatPassword] = useState('')

  async function save() {
    if (newPassword !== repeatPassword) throw formError('passwords-differ')
    await changePassword(currentPassword, newPassword)
    setCurrentPassword('')
    setNewPassword('')
    setRepeatPassword('')
    return 'Your password has been changed.'
  }

  async function sendResetLink() {
    await resetPassword(email)
    return `We sent a reset link to ${email}. Check your spam folder too.`
  }

  return (
    <SettingsForm
      title="Password"
      description="Use at least 6 characters."
      button="Change password"
      onSave={save}
      otherAction={{ label: 'Forgot it? Email me a reset link', run: sendResetLink }}
    >
      <Field label="Current password" type="password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
      <Field label="New password" type="password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" />
      <Field label="Repeat new password" type="password" value={repeatPassword} onChange={setRepeatPassword} autoComplete="new-password" />
    </SettingsForm>
  )
}

function DeleteAccountForm() {
  const { confirm } = useMessages()
  const [password, setPassword] = useState('')

  async function remove() {
    if (!(await confirm({ title: 'Delete your account?', text: "This can't be undone.", button: 'Delete' }))) return ''
    await confirmPassword(password)
    await deleteAccount()
    await logout()
    return ''
  }

  return (
    <SettingsForm
      title="Delete account"
      description="Your profile, catalog, playlists, follows and unpublished guides will be permanently deleted. Your reviews, replies, published guides and comments will stay up as “Deleted user”."
      button="Delete my account"
      onSave={remove}
      danger
    >
      <Field label="Current password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
    </SettingsForm>
  )
}

function Settings({ user, sqlUser, onProfileUpdate }) {
  return (
    <div className="min-h-screen bg-[#0e0a15] text-white">
      <Header user={user} sqlUser={sqlUser} />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-sm text-zinc-500 mt-1">
            Your picture, display name and bio are on <Link to="/profile" className="text-[#B68EDA] hover:text-white transition-colors">your profile</Link>.
          </p>
        </div>
        <UsernameForm sqlUser={sqlUser} onProfileUpdate={onProfileUpdate} />
        <PrivacyForm sqlUser={sqlUser} onProfileUpdate={onProfileUpdate} />
        <EmailForm email={user.email} />
        <PasswordForm email={user.email} />
        <DeleteAccountForm />
      </main>
    </div>
  )
}

export default Settings
