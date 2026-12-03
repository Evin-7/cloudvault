import { useEffect } from 'react'
import { feedback } from '../lib/feedback'

let validationId = 0

/** Suppress browser validation bubbles and give all forms the same accessible snackbar feedback. */
export function FormValidation() {
  useEffect(() => {
    const root = document.documentElement
    const setNoValidate = (form: HTMLFormElement) => { form.noValidate = true }
    document.querySelectorAll('form').forEach((form) => setNoValidate(form))
    const observer = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue
        if (node instanceof HTMLFormElement) setNoValidate(node)
        node.querySelectorAll('form').forEach((form) => setNoValidate(form))
      }
    })
    observer.observe(root, { childList: true, subtree: true })

    function handleSubmit(event: Event) {
      const form = event.target
      if (!(form instanceof HTMLFormElement)) return
      const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')]
      const invalid = fields.filter((field) => !field.disabled && !field.checkValidity())
      if (!invalid.length) return
      event.preventDefault()
      event.stopImmediatePropagation()
      let help = form.querySelector<HTMLSpanElement>('[data-form-validation-description]')
      if (!help) {
        help = document.createElement('span')
        help.className = 'sr-only'
        help.id = `form-validation-${++validationId}`
        help.dataset.formValidationDescription = 'true'
        form.append(help)
      }
      const invalidEmail = invalid.some((field) => field instanceof HTMLInputElement && field.type === 'email' && field.validity.typeMismatch)
      const message = invalidEmail ? 'Please enter a valid email address and check the required fields.' : 'Please complete the required fields and try again.'
      help.textContent = message
      for (const field of invalid) {
        field.setAttribute('aria-invalid', 'true')
        const existing = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
        field.setAttribute('aria-describedby', [...new Set([...existing, help.id])].join(' '))
      }
      invalid[0]?.focus()
      feedback.error(undefined, message)
    }

    function clearValidField(event: Event) {
      const field = event.target
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) || !field.hasAttribute('aria-invalid') || !field.checkValidity()) return
      field.removeAttribute('aria-invalid')
      const helpId = field.closest('form')?.querySelector<HTMLElement>('[data-form-validation-description]')?.id
      const describedBy = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== helpId)
      if (describedBy.length) field.setAttribute('aria-describedby', describedBy.join(' '))
      else field.removeAttribute('aria-describedby')
    }

    document.addEventListener('submit', handleSubmit, true)
    document.addEventListener('input', clearValidField, true)
    document.addEventListener('change', clearValidField, true)
    return () => {
      observer.disconnect()
      document.removeEventListener('submit', handleSubmit, true)
      document.removeEventListener('input', clearValidField, true)
      document.removeEventListener('change', clearValidField, true)
    }
  }, [])
  return null
}
