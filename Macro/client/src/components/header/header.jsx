import '../../index.css'
import { useState } from 'react'
import { heroImg, defaultProfile } from '../../assets/assets.js'
import { useNavigate } from 'react-router-dom';
import { logout } from '../../auth'
import { Link } from 'react-router-dom';
import { useLogin } from '../useLogin'
import HeaderSearch from './HeaderSearch'
import Notifications from './Notifications'
import SearchIcon from './SearchIcon'
import {
  Menu,
  MenuHandler,
  MenuList,
  MenuItem,
  Button,
} from "@material-tailwind/react";

const MENU_ITEM = 'px-3 py-2.5 rounded-lg text-left text-[#d9c3ee] font-semibold hover:bg-purple-500/20 hover:text-white focus:bg-purple-500/20 focus:text-white active:bg-purple-500/30 active:text-white'
// The before: line separates it from the other items
const LOGOUT_ITEM = "relative mt-3 before:content-[''] before:absolute before:inset-x-1 before:-top-1.5 before:h-px before:bg-purple-500/25 hover:bg-red-900/30 hover:text-red-300 focus:bg-red-900/30 focus:text-red-300"
const ACCOUNT_BUTTON = 'flex items-center rounded-xl border transition-colors cursor-pointer font-semibold text-sm lg:text-base'
const BAR_STYLE = 'bg-linear-to-br from-[#1f152e]/40 to-[#8726B7]/1 border border-gray-300/10 rounded-xl'

function Header({ radio, user, sqlUser, hideSearch, confirmLogout }) {
  const nav = useNavigate();
  const { loginLink } = useLogin()
  const [menuOpen, setMenuOpen] = useState(false)

  async function handleLogout() {
    if (confirmLogout && !(await confirmLogout())) return
    await logout()
    nav('/login')
  }

  return (
    <header>
      <div className="text-[#B68EDA] bg-[#160f20] w-full flex flex-wrap items-center justify-between gap-y-3 px-4 py-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:h-25 lg:py-0 lg:px-7.5 shadow-[0px_4px_6px_rgba(0,0,0,0.2)]">
        <div className="lg:-ml-3.5 lg:justify-self-start drop-shadow-[0_0_2px_#B68EDA]">
          <Button className="cursor-pointer p-0 lg:px-6 lg:py-3" onClick={() => nav('/dashboard')}><img className="w-28 min-[360px]:w-32 lg:w-43.75" src={heroImg} /></Button>
        </div>

        {radio ? (
          <div className="order-last w-full flex justify-center lg:order-none lg:w-auto">
            <div className={`flex w-full max-w-160 lg:w-116 xl:w-176 ${BAR_STYLE}`}>
              {radio}
              {/* Phones only have room for the icon */}
              <Link
                to="/search"
                aria-label="Search games"
                className="sm:hidden flex items-center px-3.5 border-l border-gray-300/10 hover:text-white transition-colors"
              >
                <SearchIcon />
              </Link>
              <HeaderSearch className="hidden sm:flex shrink-0 w-44 lg:w-40 xl:w-64 border-l border-gray-300/10 rounded-r-xl" dropdownClassName="right-0 w-80" />
            </div>
          </div>
        ) : hideSearch ? (
          // Keeps the account menu on the right
          <div className="hidden lg:block" />
        ) : (
          <HeaderSearch className={`flex order-last w-full md:order-none md:w-72 lg:w-96 xl:w-120 focus-within:border-purple-500 ${BAR_STYLE}`} />
        )}

        <div className="lg:justify-self-end flex items-center gap-2 lg:gap-3">
          {sqlUser && <Notifications key={sqlUser.id} userId={sqlUser.id} />}
          {user ? (
            <Menu open={menuOpen} handler={setMenuOpen} placement="bottom-end" offset={8}>
              <MenuHandler>
                <button
                  type="button"
                  className={`${ACCOUNT_BUTTON} gap-2.5 p-1.5 pr-3 hover:text-white hover:bg-purple-500/15 hover:border-purple-500/50 focus-visible:outline-2 focus-visible:outline-purple-400 ${
                    menuOpen
                      ? 'text-white bg-purple-500/15 border-purple-500/50'
                      : 'text-[#B68EDA] bg-[#1f152e]/60 border-gray-300/10'
                  }`}
                >
                  <img className="w-9 h-9 lg:w-11 lg:h-11 shrink-0 rounded-lg object-cover" src={sqlUser?.avatar_url || user.photoURL || defaultProfile} alt="" />
                  <span className="truncate max-[359px]:sr-only max-w-24 sm:max-w-36">
                    {sqlUser?.username || 'Account'}
                  </span>
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className={`w-4 h-4 shrink-0 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                  >
                    <path d="M5 7.5l5 5 5-5" />
                  </svg>
                </button>
              </MenuHandler>
              <MenuList className="z-30 min-w-44 p-1.5 bg-[#1a1025] border border-purple-500/30 rounded-xl shadow-xl shadow-black/50">
                <MenuItem className={MENU_ITEM} onClick={() => nav('/profile')}>Profile</MenuItem>
                <MenuItem className={MENU_ITEM} onClick={() => nav('/settings')}>Settings</MenuItem>
                <MenuItem className={MENU_ITEM} onClick={() => nav('/dashboard')}>Home</MenuItem>
                <MenuItem className={`${MENU_ITEM} ${LOGOUT_ITEM}`} onClick={handleLogout}>Log out</MenuItem>
              </MenuList>
            </Menu>
          ) : (
            <Link {...loginLink} className={`${ACCOUNT_BUTTON} px-5 py-2.5 text-white bg-purple-700 border-purple-500/50 hover:bg-purple-800`}>
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header