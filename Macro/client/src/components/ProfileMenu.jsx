import { Menu, MenuHandler, MenuItem, MenuList } from '@material-tailwind/react'
import { useNavigate } from 'react-router-dom'
import { LOGOUT_ITEM, MENU_ITEM, MENU_LIST } from './menuStyles'

function ProfileMenu({ onEdit, onLogout }) {
  const nav = useNavigate()

  return (
    <Menu placement="bottom-end" offset={8}>
      <MenuHandler>
        <button
          type="button"
          aria-label="Profile options"
          className="flex items-center justify-center w-9 h-9 text-zinc-400 border border-zinc-700 rounded-lg hover:text-white hover:border-zinc-500 aria-expanded:text-white aria-expanded:border-zinc-500 transition-colors cursor-pointer"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="w-5 h-5">
            <circle cx="4" cy="10" r="1.6" />
            <circle cx="10" cy="10" r="1.6" />
            <circle cx="16" cy="10" r="1.6" />
          </svg>
        </button>
      </MenuHandler>
      <MenuList className={MENU_LIST}>
        <MenuItem className={MENU_ITEM} onClick={onEdit}>Edit profile</MenuItem>
        <MenuItem className={MENU_ITEM} onClick={() => nav('/settings')}>Settings</MenuItem>
        <MenuItem className={`${MENU_ITEM} ${LOGOUT_ITEM}`} onClick={onLogout}>Log out</MenuItem>
      </MenuList>
    </Menu>
  )
}

export default ProfileMenu
