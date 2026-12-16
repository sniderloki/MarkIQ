import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export default function CustomSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options = [],
  placeholder = 'Select…',
  className = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  const normalized = options.map(opt =>
    typeof opt === 'object' && opt !== null ? opt : { value: opt, label: String(opt) }
  )
  const current = normalized.find(opt => String(opt.value) === String(value))

  useEffect(() => {
    if (!open) return
    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = event => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className={`custom-select ${className} ${open ? 'open' : ''}`} ref={rootRef}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        className="custom-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen(v => !v)}
      >
        <span className={current ? '' : 'custom-select-placeholder'}>
          {current ? current.label : placeholder}
        </span>
        <ChevronDown size={14} className="custom-select-chevron" />
      </button>

      {open && (
        <div className="custom-select-menu" role="listbox" aria-label={ariaLabel || placeholder}>
          {normalized.map(opt => {
            const selected = String(opt.value) === String(value)
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={selected}
                className={`custom-select-option ${selected ? 'selected' : ''}`}
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
              >
                <span>{opt.label}</span>
                {selected && <Check size={13} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
