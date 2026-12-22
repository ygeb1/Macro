function Radio({ activeTab, onTabChange }) {
  const tabs = [
    { value: 'home', label: 'Home' },
    { value: 'following', label: 'Your Feed' },
    { value: 'friends', label: 'Friends' },
  ]

  return (
    <div className="flex w-full max-w-120 lg:w-100 xl:w-120 overflow-hidden bg-linear-to-br from-[#1f152e]/40 to-[#8726B7]/1 border border-gray-300/10 shadow-black rounded-xl select-none">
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
          <span className="block py-2.5 text-center rounded-xl text-sm sm:text-base font-semibold tracking-wide sm:tracking-widest whitespace-nowrap text-[#B68EDA] hover:text-white peer-checked:bg-linear-to-r peer-checked:from-[blueviolet] peer-checked:to-[violet] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-violet-300 transition duration-150 ease-in-out">
            {tab.label}
          </span>
        </label>
      ))}
    </div>
  )
}

export default Radio
