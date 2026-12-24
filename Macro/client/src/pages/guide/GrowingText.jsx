// A text box that grows with its text
// The hidden copy behind it sets the height
function GrowingText({ value, placeholder, className = '', ...props }) {
  return (
    <div className={`grid min-w-0 ${className}`}>
      <span aria-hidden="true" className="invisible [grid-area:1/1] min-w-0 whitespace-pre-wrap wrap-anywhere">
        {value || placeholder}{' '}
      </span>
      <textarea
        rows={1}
        value={value}
        placeholder={placeholder}
        className="[grid-area:1/1] min-w-0 w-full p-0 bg-transparent placeholder-zinc-600 resize-none overflow-hidden wrap-anywhere focus:outline-none"
        {...props}
      />
    </div>
  )
}

export default GrowingText
