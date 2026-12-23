import '../../index.css'
import { heroImg, defaultProfile } from '../../assets/assets.js'
import { useNavigate } from 'react-router-dom';
import { logout } from '../../auth'
import { Link } from 'react-router-dom';
import HeaderSearch from './HeaderSearch'
import SearchIcon from './SearchIcon'
import {
  Menu,
  MenuHandler,
  MenuList,
  MenuItem,
  Button,
} from "@material-tailwind/react";

const BAR_STYLE = 'bg-linear-to-br from-[#1f152e]/40 to-[#8726B7]/1 border border-gray-300/10 rounded-xl'

function Header({ radio, user, sqlUser, hideSearch, confirmLogout }) {
  const nav = useNavigate();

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

        <div className="flex items-center gap-3 lg:justify-self-end">
          <Menu>
            <MenuHandler className="text-[#B68EDA] px-3 py-2 lg:py-2.5 w-20 min-[360px]:w-28 sm:w-40 bg-linear-to-br from-[#1f152e]/40 to-[#8726B7]/1 border border-gray-300/10 shadow-black rounded-xl">
              <Button>
                <span className="block w-full truncate text-left text-sm lg:text-base font-semibold normal-case hover:underline cursor-pointer">
                  {sqlUser?.username || 'Account'}
                </span>
              </Button>
            </MenuHandler>
            <MenuList className="z-30 text-[#B68EDA] p-3 w-40 bg-linear-to-br from-[#1f152e] to-[#160f20] border border-gray-300/10 shadow-black rounded-xl">
              <MenuItem className="py-3 hover:underline cursor-pointer" onClick={() => nav('/profile')}>Profile</MenuItem>
              <MenuItem className="py-3 hover:underline cursor-pointer" onClick={() => nav('/dashboard')}>Home</MenuItem>
              <MenuItem className="py-3 hover:underline cursor-pointer" onClick={handleLogout}>Logout</MenuItem>
            </MenuList>
          </Menu>
          <img className="w-10 h-10 lg:w-15 lg:h-15 shrink-0 rounded-full object-cover" src={sqlUser?.avatar_url || user?.photoURL || defaultProfile} />
        </div>
      </div>
    </header>
  );
}

export default Header