function Radio({ activeTab, onTabChange }) {
  const tabs = [
    { value: 'home', label: 'Home' },
    { value: 'following', label: 'Your Feed' },
    { value: 'friends', label: 'Friends' },
  ]

  return (
    <div className="flex flex-1 min-w-0 select-none">
      {tabs.map(tab => (
        <label key={tab.value} className="flex-1 cursor-pointer">
          <input
            type="radio"
            name="radio"
            value={tab.value}
            className="peer sr-only"
            checked={activeTab === tab.value}
            onChange={() => onTabChange(tab.value)}
          />
          <span className="block py-2.5 text-center rounded-xl text-sm sm:text-base font-semibold tracking-wide xl:tracking-widest whitespace-nowrap text-[#B68EDA] hover:text-white peer-checked:bg-linear-to-r peer-checked:from-[blueviolet] peer-checked:to-[violet] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-violet-300 transition duration-150 ease-in-out">
            {tab.label}
          </span>
        </label>
      ))}
    </div>
  )
}

export default Radio
