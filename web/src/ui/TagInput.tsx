import { useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { tx } from '../i18n'

type TagInputProps = {
  id: string
  value: string[]
  onChange: (value: string[]) => void
  onBlur?: () => void
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
}

export function TagInput({ id, value, onChange, onBlur, disabled, invalid, describedBy }: TagInputProps) {
  const [draft, setDraft] = useState('')

  function commitDraft() {
    const tag = draft.trim().replace(/,$/, '').trim()
    if (!tag) return
    if (!value.some((existing) => existing.localeCompare(tag, undefined, { sensitivity: 'accent' }) === 0)) {
      onChange([...value, tag])
    }
    setDraft('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      commitDraft()
    } else if (event.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  return <div className={`tag-input ${invalid ? 'is-invalid' : ''}`}>
    {value.map((tag, index) => <span className="tag-chip" key={`${tag}-${index}`}>
      <span>{tag}</span>
      {!disabled && <button type="button" aria-label={tx('Remove {{tag}}', { tag })} onClick={() => onChange(value.filter((_, current) => current !== index))}><X size={13} /></button>}
    </span>)}
    <input
      id={id}
      value={draft}
      disabled={disabled}
      placeholder={value.length ? '' : tx('Add a tag')}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => { commitDraft(); onBlur?.() }}
    />
  </div>
}
