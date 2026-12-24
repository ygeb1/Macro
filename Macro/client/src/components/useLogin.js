import { useLocation, useNavigate } from 'react-router-dom'

// Sends visitors to the login page and back to this page afterwards
export function useLogin() {
  const nav = useNavigate()
  const { pathname, search } = useLocation()
  const loginLink = { to: '/login', state: { from: pathname + search, mode: 'login' } }

  return {
    loginLink,
    goToLogin: () => nav(loginLink.to, { state: loginLink.state }),
  }
}
