import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { languageOptions, setLanguage, tx, type LanguageCode } from '../i18n'
import './LanguageSwitcher.css'

type LanguageSwitcherProps = {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  containerRef?: RefObject<HTMLDivElement | null>
  triggerRef?: RefObject<HTMLButtonElement | null>
}

function Flag({ language }: { language: LanguageCode }) {
  const common = { viewBox: '0 0 60 36', className: 'language-flag', 'aria-hidden': true as const }
  if (language === 'en') return <svg {...common}><rect width="60" height="36" fill="#244477" /><path d="M0 0 60 36M60 0 0 36" stroke="#fff" strokeWidth="8" /><path d="M0 0 60 36M60 0 0 36" stroke="#c8102e" strokeWidth="3" /><path d="M30 0v36M0 18h60" stroke="#fff" strokeWidth="12" /><path d="M30 0v36M0 18h60" stroke="#c8102e" strokeWidth="6" /></svg>
  if (language === 'nl') return <svg {...common}><rect width="60" height="12" fill="#ae1c28" /><rect y="12" width="60" height="12" fill="#fff" /><rect y="24" width="60" height="12" fill="#21468b" /></svg>
  if (language === 'de') return <svg {...common}><rect width="60" height="12" fill="#171717" /><rect y="12" width="60" height="12" fill="#d00" /><rect y="24" width="60" height="12" fill="#ffce00" /></svg>
  return <svg {...common}><rect width="60" height="36" fill="#fff" /><path d="M18 0h8v36h-8zM0 14h60v8H0z" fill="#003580" /></svg>
}

export function LanguageSwitcher({ open: controlledOpen, onOpenChange, containerRef, triggerRef: externalTriggerRef }: LanguageSwitcherProps) {
  const { i18n } = useTranslation()
  const [localOpen, setLocalOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const closeTimerRef = useRef<number | undefined>(undefined)
  const open = controlledOpen ?? localOpen
  const wrapperRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const current = languageOptions.find((language) => language.code === (i18n.resolvedLanguage || 'en')) ?? languageOptions[0]

  const setOpen = useCallback((next: boolean) => {
    window.clearTimeout(closeTimerRef.current)
    if (next) setClosing(false)
    else if (open) {
      setClosing(true)
      closeTimerRef.current = window.setTimeout(() => setClosing(false), 140)
    }
    if (controlledOpen === undefined) setLocalOpen(next)
    onOpenChange?.(next)
  }, [controlledOpen, onOpenChange, open])

  useEffect(() => {
    if (!open) return () => window.clearTimeout(closeTimerRef.current)
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !wrapperRef.current?.contains(event.target)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      ;(externalTriggerRef?.current ?? buttonRef.current)?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown) }
  }, [open, controlledOpen, externalTriggerRef, setOpen])

  function toggle() {
    setOpen(!open)
  }

  return <div ref={(node) => { wrapperRef.current = node; if (containerRef) containerRef.current = node }} className="language-switcher">
    <button ref={(node) => { buttonRef.current = node; if (externalTriggerRef) externalTriggerRef.current = node }} type="button" className="language-switcher-trigger" aria-label={current.label} aria-haspopup="menu" aria-expanded={open} aria-controls="language-menu" onClick={toggle}>
      <Flag language={current.code} /><span>{current.shortLabel}</span><ChevronDown size={13} aria-hidden="true" />
    </button>
    {(open || closing) && <div id="language-menu" className={`language-switcher-menu${closing ? ' is-closing' : ''}`} role="menu" aria-label={tx('Select language')} inert={closing}>
      {languageOptions.map((language) => <button key={language.code} type="button" role="menuitemradio" aria-checked={current.code === language.code} className={`language-option ${current.code === language.code ? 'selected' : ''}`} onClick={() => { void setLanguage(language.code); setOpen(false) }}>
        <Flag language={language.code} /><span>{language.label}</span>{current.code === language.code && <Check size={15} aria-hidden="true" />}
      </button>)}
    </div>}
  </div>
}
