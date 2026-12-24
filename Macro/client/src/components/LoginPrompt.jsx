import { Link } from 'react-router-dom'
import { useLogin } from './useLogin'

function LoginPrompt({ children, className = '' }) {
  const { loginLink } = useLogin()

  return (
    <p className={`text-sm text-zinc-500 ${className}`}>
      <Link {...loginLink} className="font-semibold text-[#B68EDA] hover:text-white transition-colors">Log in</Link> {children}
    </p>
  )
}

export default LoginPrompt
