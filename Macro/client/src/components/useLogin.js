import { useLocation, useNavigate } from 'react-router-dom'

// Sends visitors to the login page and back to this page afterwards
export function useLogin() {
  const nav = useNavigate()
  const { pathname, search } = useLocation()
  const from = pathname + search
  const loginLink = { to: '/login', state: { from, mode: 'login' } }

  return {
    loginLink,
    signUpLink: { to: '/login', state: { from, mode: 'register' } },
    goToLogin: () => nav(loginLink.to, { state: loginLink.state }),
  }
}
