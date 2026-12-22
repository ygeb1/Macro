import '../../index.css'
import { heroImg, defaultProfile } from '../../assets/assets.js'
import { useNavigate } from 'react-router-dom';
import { logout } from '../../auth'
import { Link } from 'react-router-dom';
import {
  Menu,
  MenuHandler,
  MenuList,
  MenuItem,
  Button,
} from "@material-tailwind/react";

function Header({ radio, user, sqlUser}) {
  const nav = useNavigate();

  async function handleLogout() {
    await logout()
    nav('/login')
  }

  return (
    <header>
      <div className="text-[#B68EDA] bg-[#160f20] w-full flex flex-wrap items-center justify-between gap-y-3 px-4 py-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:h-25 lg:py-0 lg:px-7.5 shadow-[0px_4px_6px_rgba(0,0,0,0.2)]">
        <div className="lg:-ml-3.5 lg:justify-self-start drop-shadow-[0_0_2px_#B68EDA]">
          <Button className="cursor-pointer p-0 lg:px-6 lg:py-3" onClick={() => nav('/dashboard')}><img className="w-28 min-[360px]:w-32 lg:w-43.75" src={heroImg} /></Button>
        </div>

        <div className={`relative flex items-center justify-center gap-4 ${radio ? 'order-last w-full lg:order-none lg:w-auto' : ''}`}>
          {radio}
          <Link
              to="/search"
              className={`shrink-0 text-zinc-500 hover:text-[#B68EDA] transition-colors ${radio ? 'xl:absolute xl:left-[105%]' : ''}`}
              title="Search games"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
          </Link>
        </div>

        <div className="flex items-center gap-3 lg:justify-self-end">
          <Menu>
            <MenuHandler className="text-[#B68EDA] px-3 py-2 lg:py-2.5 w-20 min-[360px]:w-28 sm:w-40 bg-linear-to-br from-[#1f152e]/40 to-[#8726B7]/1 border border-gray-300/10 shadow-black rounded-xl">
              <Button>
                <span className="block w-full truncate text-left text-sm lg:text-base font-semibold normal-case hover:underline cursor-pointer">
                  {sqlUser?.username || 'Account'}
                </span>
              </Button>
            </MenuHandler>
            <MenuList className="text-[#B68EDA] p-3 w-40 bg-linear-to-br from-[#1f152e] to-[#160f20] border border-gray-300/10 shadow-black rounded-xl">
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