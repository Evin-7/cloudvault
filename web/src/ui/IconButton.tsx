import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { clsx } from 'clsx'

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  children: ReactNode
}

export function IconButton({ label, children, className, type = 'button', ...props }: IconButtonProps) {
  return <button {...props} type={type} className={clsx('icon-button', className)} aria-label={label}>{children}</button>
}
