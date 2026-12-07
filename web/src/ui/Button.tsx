import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { clsx } from 'clsx'
import { tx } from '../i18n'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
export type ButtonSize = 'sm' | 'md' | 'lg'
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  loadingLabel?: string
  children: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  variant = 'primary', size = 'md', loading = false, loadingLabel, disabled, className, children, ...props
}, ref) {
  const sizeClasses: Record<ButtonSize, string> = { sm: 'min-h-8 px-2.5 text-xs', md: 'min-h-10 px-3.5 text-sm', lg: 'min-h-11 px-4 text-sm' }
  const variantClasses: Record<ButtonVariant, string> = {
    primary: 'bg-brand text-white hover:bg-brand-hover',
    secondary: 'border border-border bg-surface text-text-primary hover:bg-surface-muted',
    outline: 'border border-border bg-transparent text-text-primary hover:bg-surface-muted',
    ghost: 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
    destructive: 'bg-danger text-white hover:brightness-95',
  }
  return <button
    {...props}
    ref={ref}
    className={clsx('ui-button inline-flex flex-row flex-nowrap items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-ui font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-60', sizeClasses[size], variantClasses[variant], className)}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
  >
    {loading && <LoaderCircle className="spin size-4 shrink-0" aria-hidden="true" />}
    <span className="ui-button__content">{loading && loadingLabel ? tx(loadingLabel) : children}</span>
  </button>
})
