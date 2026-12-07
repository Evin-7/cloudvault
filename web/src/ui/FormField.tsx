import { useId, type ReactNode } from 'react'
import { useFormContext, type FieldValues, type Path } from 'react-hook-form'
import { tx } from '../i18n'
import './FormField.css'

type FieldAccess = {
  id: string
  invalid: boolean
  describedBy?: string
}

type FormFieldProps = {
  /** React Hook Form field path (also used to find its error). */
  name: string
  label: string
  description?: string
  className?: string
  children: (access: FieldAccess) => ReactNode
}

function readFieldError(errors: unknown, name: string): { message: string; type?: string } | undefined {
  let value: unknown = errors
  for (const part of name.split('.')) {
    if (!value || typeof value !== 'object') return undefined
    value = (value as Record<string, unknown>)[part]
  }
  if (!value || typeof value !== 'object') return undefined
  const error = value as Record<string, unknown>
  const message = error.message
  return typeof message === 'string' ? { message, type: typeof error.type === 'string' ? error.type : undefined } : undefined
}

export function FormField({ name, label, description, className, children }: FormFieldProps) {
  const id = useId()
  const { formState: { errors }, getFieldState } = useFormContext<FieldValues>()
  const error = readFieldError(errors, name)
  const fieldState = getFieldState(name as Path<FieldValues>)
  const visibleError = error && (fieldState.isDirty || fieldState.isTouched || error.type === 'server') ? tx(error.message) : undefined
  const descriptionId = description ? `${id}-description` : undefined
  const errorId = visibleError ? `${id}-error` : undefined
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined

  return <div className={className ? `cv-form-field ${className}` : 'cv-form-field'}>
    <label className="cv-form-field__label" htmlFor={id}>{label}</label>
    {children({ id, invalid: Boolean(visibleError), describedBy })}
    {description && <small className="cv-form-field__description" id={descriptionId}>{description}</small>}
    {visibleError && <span className="cv-form-field__error" id={errorId} role="alert">{visibleError}</span>}
  </div>
}
